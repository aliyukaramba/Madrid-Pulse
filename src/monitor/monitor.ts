// Monitoring tick: fetch new posts from the official account, store them, de-duplicate,
// and advance the cursor only when every post in the batch was stored successfully.
// Classification, importance scoring and publishing are later phases.

import { eq } from 'drizzle-orm';
import { getDb, logEvent, type Db } from '../db/client';
import * as schema from '../db/schema';
import type { Env } from '../env';
import { createXClient } from '../x/client';
import { XApiError } from '../x/types';
import { advanceCursor, selectNewPosts } from './cursor';

const RATE_LIMIT_FALLBACK_MS = 15 * 60 * 1000;

export interface MonitorResult {
  skipped: boolean;
  reason?: string;
  fetched: number;
  discovered: number;
  duplicates: number;
  failed: number;
  trigger: 'cron' | 'http';
}

function emptyResult(trigger: 'cron' | 'http', reason: string, skipped = true): MonitorResult {
  return { skipped, reason, fetched: 0, discovered: 0, duplicates: 0, failed: 0, trigger };
}

async function setTaskStatus(db: Db, status: string, cursor?: string | null) {
  const now = Date.now();
  await db
    .update(schema.scheduledTasks)
    .set({
      lastRunAt: now,
      nextRunAt: Math.ceil((now + 1) / (5 * 60 * 1000)) * 5 * 60 * 1000,
      lastStatus: status,
      ...(cursor !== undefined ? { cursor } : {}),
      updatedAt: now,
    })
    .where(eq(schema.scheduledTasks.name, 'news_monitor'));
}

export async function runMonitorTick(env: Env, trigger: 'cron' | 'http'): Promise<MonitorResult> {
  const db = getDb(env.DB);
  const now = Date.now();

  const settings = await db.select().from(schema.automationSettings).where(eq(schema.automationSettings.id, 1)).get();
  if (!settings || settings.monitoringEnabled !== 1) {
    await logEvent(db, { level: 'INFO', event: 'MONITOR_SKIPPED', message: 'Monitoring disabled in settings', metadata: { trigger } });
    return emptyResult(trigger, 'monitoring_disabled');
  }

  const xConn = await db.select().from(schema.apiConnections).where(eq(schema.apiConnections.provider, 'x')).get();
  if (xConn?.rateLimitedUntil && xConn.rateLimitedUntil > now) {
    await setTaskStatus(db, `RATE_LIMITED until ${new Date(xConn.rateLimitedUntil).toISOString()}`);
    await logEvent(db, { level: 'WARN', event: 'MONITOR_SKIPPED', message: 'X rate limit window still open', metadata: { trigger } });
    return emptyResult(trigger, 'rate_limited');
  }

  const accountId = env.REAL_MADRID_ACCOUNT_ID;
  if (!accountId) {
    await setTaskStatus(db, 'CONFIG_ERROR: REAL_MADRID_ACCOUNT_ID is not set');
    await logEvent(db, { level: 'ERROR', event: 'MONITOR_CONFIG_ERROR', message: 'REAL_MADRID_ACCOUNT_ID is not set' });
    return emptyResult(trigger, 'missing_account_id');
  }

  const task = await db.select().from(schema.scheduledTasks).where(eq(schema.scheduledTasks.name, 'news_monitor')).get();
  const cursor = task?.cursor ?? null;
  const client = createXClient(env);

  let posts;
  try {
    posts = await client.getRecentPosts(accountId, cursor);
  } catch (err) {
    return handleXFailure(db, err, trigger);
  }

  const fresh = selectNewPosts(posts, cursor);
  let discovered = 0;
  let duplicates = 0;
  let failed = 0;

  for (const post of fresh) {
    try {
      const inserted = await db
        .insert(schema.news)
        .values({
          id: crypto.randomUUID(),
          xPostId: post.id,
          authorXId: post.authorId,
          text: post.text,
          sourceUrl: `https://x.com/i/web/status/${post.id}`,
          postedAt: Date.parse(post.createdAt) || now,
          mediaJson: post.media.length ? JSON.stringify(post.media) : null,
          status: 'DISCOVERED',
          createdAt: now,
          updatedAt: now,
        })
        .onConflictDoNothing({ target: schema.news.xPostId })
        .returning({ id: schema.news.id });

      if (inserted.length > 0) {
        discovered++;
        await logEvent(db, {
          level: 'INFO',
          event: 'POST_DISCOVERED',
          message: 'New post stored',
          entityType: 'news',
          entityId: inserted[0].id,
          metadata: { xPostId: post.id, mode: client.mode },
        });
        // Hand off to classification. If the send fails, the row stays DISCOVERED and the
        // classify-pending sweep picks it up, so a send failure never loses a post.
        try {
          await env.AI_QUEUE.send({ type: 'classify', newsId: inserted[0].id });
        } catch (err) {
          await logEvent(db, { level: 'WARN', event: 'QUEUE_SEND_FAILED', message: String(err), entityType: 'news', entityId: inserted[0].id });
        }
      } else {
        duplicates++;
        await logEvent(db, {
          level: 'DEBUG',
          event: 'POST_DUPLICATE',
          message: 'Post already stored; ignored',
          metadata: { xPostId: post.id },
        });
      }
    } catch (err) {
      failed++;
      await logEvent(db, {
        level: 'ERROR',
        event: 'POST_STORE_FAILED',
        message: `Failed to store post ${post.id}: ${String(err)}`,
        metadata: { xPostId: post.id },
      });
    }
  }

  // Advance the cursor only if the whole batch was stored. A failed post is retried next tick.
  const newCursor = failed === 0 ? advanceCursor(cursor, posts.map((p) => p.id)) : cursor;

  const now2 = Date.now();
  await db
    .update(schema.apiConnections)
    .set({
      status: client.mode === 'mock' ? 'MOCK' : 'CONNECTED',
      lastCheckedAt: now2,
      lastError: null,
      rateLimitedUntil: null,
      updatedAt: now2,
    })
    .where(eq(schema.apiConnections.provider, 'x'));

  const summary = `OK: fetched ${fresh.length} new, stored ${discovered}, duplicates ${duplicates}, failed ${failed} (${client.mode})`;
  await setTaskStatus(db, summary, newCursor);
  await logEvent(db, {
    level: failed > 0 ? 'WARN' : 'INFO',
    event: 'MONITOR_RUN',
    message: summary,
    metadata: { trigger, fetched: posts.length, fresh: fresh.length, discovered, duplicates, failed, cursor: newCursor },
  });

  return { skipped: false, fetched: posts.length, discovered, duplicates, failed, trigger };
}

async function handleXFailure(db: Db, err: unknown, trigger: 'cron' | 'http'): Promise<MonitorResult> {
  const now = Date.now();
  if (!(err instanceof XApiError)) throw err; // unexpected: let the Worker surface it

  if (err.kind === 'RATE_LIMITED') {
    const until = err.resetAt ?? now + RATE_LIMIT_FALLBACK_MS;
    await db
      .update(schema.apiConnections)
      .set({ status: 'RATE_LIMITED', lastError: err.message, rateLimitedUntil: until, lastCheckedAt: now, updatedAt: now })
      .where(eq(schema.apiConnections.provider, 'x'));
    await setTaskStatus(db, `RATE_LIMITED until ${new Date(until).toISOString()}`);
    await logEvent(db, { level: 'WARN', event: 'X_RATE_LIMITED', message: err.message, metadata: { trigger, until } });
    return emptyResult(trigger, 'rate_limited');
  }

  const connStatus = err.kind === 'AUTH' || err.kind === 'CONFIG' || err.kind === 'PERMANENT' ? 'ERROR' : null;
  if (connStatus) {
    await db
      .update(schema.apiConnections)
      .set({ status: 'ERROR', lastError: err.message, lastCheckedAt: now, updatedAt: now })
      .where(eq(schema.apiConnections.provider, 'x'));
  }
  await setTaskStatus(db, `ERROR (${err.kind}): ${err.message}`);
  await logEvent(db, {
    level: 'ERROR',
    event: 'X_API_ERROR',
    message: err.message,
    metadata: { trigger, kind: err.kind, httpStatus: err.httpStatus },
  });
  return emptyResult(trigger, err.kind.toLowerCase(), false);
}
