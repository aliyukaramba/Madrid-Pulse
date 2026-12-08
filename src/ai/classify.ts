// Classifies one stored post. Idempotent: a post is claimed (DISCOVERED -> QUEUED) before the
// model call, so a redelivered queue message cannot classify it twice.
import { and, eq } from 'drizzle-orm';
import { getDb, logEvent } from '../db/client';
import * as schema from '../db/schema';
import type { Env } from '../env';
import { createAIClient } from './client';
import { ClassificationSchema, type Classification } from './schema';
import { evaluateGuardrails, type Decision } from './guardrails';
import { importanceScore } from './importance';
import { AIError } from './types';

export type ClassifyOutcome = Decision | 'SKIPPED' | 'FAILED';

export async function classifyNews(env: Env, newsId: string): Promise<ClassifyOutcome> {
  const db = getDb(env.DB);
  const now = Date.now();

  // Claim the row. If nothing is claimed, another worker has it or it is already done.
  const claimed = await db
    .update(schema.news)
    .set({ status: 'QUEUED', updatedAt: now })
    .where(and(eq(schema.news.id, newsId), eq(schema.news.status, 'DISCOVERED')))
    .returning({ id: schema.news.id });
  if (claimed.length === 0) return 'SKIPPED';

  const row = await db.select().from(schema.news).where(eq(schema.news.id, newsId)).get();
  const settings = await db.select().from(schema.automationSettings).where(eq(schema.automationSettings.id, 1)).get();
  if (!row || !settings) {
    await db.update(schema.news).set({ status: 'DISCOVERED', updatedAt: Date.now() }).where(eq(schema.news.id, newsId));
    throw new AIError('News row or settings missing', 'PERMANENT');
  }

  const categories = JSON.parse(settings.enabledCategories) as string[];
  const client = createAIClient(env);

  try {
    const output = await client.classifyPost({
      text: row.text,
      mediaTypes: row.mediaJson ? (JSON.parse(row.mediaJson) as { type: string }[]).map((m) => m.type) : [],
      postedAt: new Date(row.postedAt).toISOString(),
      categories: schema.NEWS_CATEGORIES,
    });

    // Never trust model output without validation.
    const parsed = ClassificationSchema.safeParse(output.raw);
    if (!parsed.success) {
      throw new AIError(`Model output failed validation: ${parsed.error.issues.map((i) => i.path.join('.')).join(', ')}`, 'PERMANENT');
    }
    const c: Classification = parsed.data;

    const g = evaluateGuardrails({
      classification: c,
      sourceText: row.text,
      confidenceThreshold: settings.aiConfidenceThreshold,
      enabledCategories: categories,
    });

    const extracted = {
      headline: c.headline,
      players: g.verifiedPlayers,
      formation: c.formation,
      transferConfirmation: c.transferConfirmation,
      matchDetails: g.verifiedMatchDetails,
    };

    await db
      .update(schema.news)
      .set({
        category: c.category,
        importanceScore: importanceScore(c.category, c.confidence),
        aiSummary: c.summary,
        extractedJson: JSON.stringify(extracted),
        aiModel: output.model,
        status: g.decision,
        errorMessage: g.reasons.length ? g.reasons.join('; ') : null,
        updatedAt: Date.now(),
      })
      .where(eq(schema.news.id, newsId));

    // Keep a draft caption for anything a human might act on. Ignored posts get none.
    if (g.decision !== 'IGNORED') {
      const existing = await db.select({ id: schema.generatedContent.id }).from(schema.generatedContent)
        .where(eq(schema.generatedContent.newsId, newsId)).get();
      if (!existing) {
        const ts = Date.now();
        await db.insert(schema.generatedContent).values({
          id: crypto.randomUUID(),
          newsId,
          category: c.category,
          template: null,
          caption: c.caption,
          captionLanguage: settings.captionLanguage,
          status: 'DRAFT',
          createdAt: ts,
          updatedAt: ts,
        });
      }
    }

    await logEvent(db, {
      level: g.decision === 'CLASSIFIED' ? 'INFO' : 'WARN',
      event: 'AI_CLASSIFIED',
      message: `${c.category} -> ${g.decision} (confidence ${c.confidence.toFixed(2)})`,
      entityType: 'news',
      entityId: newsId,
      metadata: { mode: client.mode, model: output.model, reasons: g.reasons },
    });
    return g.decision;
  } catch (err) {
    if (err instanceof AIError && err.kind === 'TRANSIENT') {
      // Return the post to the queue's retry path.
      await db.update(schema.news).set({ status: 'DISCOVERED', updatedAt: Date.now() }).where(eq(schema.news.id, newsId));
      await logEvent(db, { level: 'WARN', event: 'AI_TRANSIENT', message: err.message, entityType: 'news', entityId: newsId });
      throw err;
    }
    const message = err instanceof Error ? err.message : String(err);
    await db
      .update(schema.news)
      .set({ status: 'FAILED', errorMessage: message, updatedAt: Date.now() })
      .where(eq(schema.news.id, newsId));
    await logEvent(db, { level: 'ERROR', event: 'AI_FAILED', message, entityType: 'news', entityId: newsId });
    return 'FAILED';
  }
}
