// Renders the graphic for one generated_content row and stores it in the private bucket.
// Idempotent: a row that is already rendered is skipped. Render failures are recorded and not retried;
// storage failures are rethrown so the queue retries them.
import { eq } from 'drizzle-orm';
import { getDb, logEvent } from '../db/client';
import * as schema from '../db/schema';
import type { Env } from '../env';
import { renderPng } from './render';
import { getBackground } from './background';
import { buildTemplate, SPECS, templateForCategory, type PlayerCard, type TemplateData } from './templates';
import { toDataUrl, sniffPhoto, MAX_PHOTO_BYTES } from './sniff';
import { matchPlayerByName } from '../players/repo';

export type RenderOutcome = 'RENDERED' | 'SKIPPED' | 'FAILED';

interface Extracted {
  headline?: string;
  players?: { name: string; position: 'GK' | 'DF' | 'MF' | 'FW' | null }[];
  formation?: string | null;
  matchDetails?: { opponent: string | null; competition: string | null; kickoff: string | null; stadium: string | null; score: string | null };
}

function dateLabel(ms: number): string {
  return new Date(ms).toLocaleDateString('en-GB', { timeZone: 'Africa/Lagos', day: 'numeric', month: 'short', year: 'numeric' });
}

export async function renderContent(env: Env, contentId: string): Promise<RenderOutcome> {
  const db = getDb(env.DB);
  const content = await db.select().from(schema.generatedContent).where(eq(schema.generatedContent.id, contentId)).get();
  if (!content) return 'SKIPPED';
  if (content.imageR2Key && content.renderedAt) return 'SKIPPED'; // already rendered: idempotent

  const news = await db.select().from(schema.news).where(eq(schema.news.id, content.newsId)).get();
  const templateName = templateForCategory(content.category);
  if (!news || !templateName) {
    await db.update(schema.generatedContent).set({ status: 'DRAFT', errorMessage: 'No graphic template for this category', updatedAt: Date.now() }).where(eq(schema.generatedContent.id, contentId));
    return 'SKIPPED';
  }

  let data: TemplateData;
  try {
    const extracted: Extracted = news.extractedJson ? JSON.parse(news.extractedJson) : {};
    const dbPlayers = await db.select().from(schema.players).where(eq(schema.players.isActive, 1)).all();

    const cards: PlayerCard[] = [];
    for (const announced of extracted.players ?? []) {
      const match = matchPlayerByName(dbPlayers, announced.name);
      let photoDataUrl: string | null = null;
      if (match && match.photoRightsAttested === 1 && match.photoR2Key) {
        const obj = await env.MEDIA_BUCKET.get(match.photoR2Key);
        if (obj) {
          const bytes = new Uint8Array(await obj.arrayBuffer());
          const type = sniffPhoto(bytes);
          if (type && bytes.length <= MAX_PHOTO_BYTES) photoDataUrl = toDataUrl(bytes, type);
        }
      }
      cards.push({
        name: announced.name,
        position: announced.position ?? (match?.position as PlayerCard['position']) ?? null,
        shirtNumber: match?.shirtNumber ?? null,
        photoDataUrl,
      });
    }

    const md = extracted.matchDetails;
    data = {
      headline: extracted.headline ?? news.text.slice(0, 80),
      caption: content.caption ?? undefined,
      opponent: md?.opponent ?? null,
      competition: md?.competition ?? null,
      kickoff: md?.kickoff ?? null,
      stadium: md?.stadium ?? null,
      score: md?.score ?? null,
      formation: extracted.formation ?? null,
      dateLabel: dateLabel(news.postedAt),
      players: cards,
      injuryNote: content.caption ?? null,
    };
  } catch (err) {
    return failRender(db, contentId, news.id, `Could not prepare graphic data: ${String(err)}`);
  }

  let png: Uint8Array;
  try {
    const spec = SPECS[templateName];
    const background = await getBackground(env, templateName);
    png = await renderPng(buildTemplate(templateName, { ...data, background }), spec.width);
  } catch (err) {
    return failRender(db, contentId, news.id, `Render failed: ${String(err)}`, err instanceof Error ? err.stack : undefined);
  }

  // Storage errors are not the content's fault: rethrow so the queue retries.
  const key = `graphics/${contentId}.png`;
  await env.MEDIA_BUCKET.put(key, png, { httpMetadata: { contentType: 'image/png' } });

  const now = Date.now();
  await db
    .update(schema.generatedContent)
    .set({
      template: templateName,
      imageR2Key: key,
      status: 'READY',
      renderAttempts: content.renderAttempts + 1,
      renderedAt: now,
      errorMessage: null,
      updatedAt: now,
    })
    .where(eq(schema.generatedContent.id, contentId));
  await logEvent(db, {
    level: 'INFO',
    event: 'GRAPHIC_RENDERED',
    message: `${templateName} rendered (${png.length} bytes)`,
    entityType: 'generated_content',
    entityId: contentId,
    metadata: { key, bytes: png.length },
  });
  return 'RENDERED';
}

async function failRender(db: ReturnType<typeof getDb>, contentId: string, newsId: string, message: string, stack?: string): Promise<'FAILED'> {
  const now = Date.now();
  await db
    .update(schema.generatedContent)
    .set({ status: 'DRAFT', errorMessage: message, renderAttempts: 1, updatedAt: now })
    .where(eq(schema.generatedContent.id, contentId));
  await logEvent(db, { level: 'ERROR', event: 'GRAPHIC_FAILED', message, entityType: 'generated_content', entityId: contentId, metadata: { newsId, stack: stack?.slice(0, 1500) } });
  return 'FAILED';
}

