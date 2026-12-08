// Player database operations: validation, CRUD and authorised photo storage.
import { z } from 'zod';
import { eq } from 'drizzle-orm';
import type { Db } from '../db/client';
import * as schema from '../db/schema';
import type { Env } from '../env';
import { MAX_PHOTO_BYTES, sniffPhoto, type PhotoType } from '../graphics/sniff';
import { namedInSource } from '../ai/guardrails';

export const PlayerInputSchema = z.object({
  fullName: z.string().trim().min(2).max(80),
  position: z.enum(['GK', 'DF', 'MF', 'FW']).nullable(),
  shirtNumber: z.number().int().min(1).max(99).nullable(),
  source: z.string().trim().min(2).max(120),
});
export type PlayerInput = z.infer<typeof PlayerInputSchema>;

/** Parses a form submission into a typed player. Blank optional fields become null. */
export function parsePlayerForm(form: Record<string, unknown>): PlayerInput {
  const str = (k: string) => (typeof form[k] === 'string' ? (form[k] as string).trim() : '');
  const shirt = str('shirtNumber');
  return PlayerInputSchema.parse({
    fullName: str('fullName'),
    position: str('position') || null,
    shirtNumber: shirt === '' ? null : Number(shirt),
    source: str('source') || 'manual',
  });
}

export async function createPlayer(db: Db, input: PlayerInput): Promise<string> {
  const id = crypto.randomUUID();
  const now = Date.now();
  await db.insert(schema.players).values({
    id,
    fullName: input.fullName,
    position: input.position,
    shirtNumber: input.shirtNumber,
    isActive: 1,
    source: input.source,
    createdAt: now,
    updatedAt: now,
  });
  return id;
}

export async function updatePlayer(db: Db, id: string, input: PlayerInput): Promise<void> {
  await db
    .update(schema.players)
    .set({ fullName: input.fullName, position: input.position, shirtNumber: input.shirtNumber, source: input.source, updatedAt: Date.now() })
    .where(eq(schema.players.id, id));
}

export async function setPlayerActive(db: Db, id: string, active: boolean): Promise<void> {
  await db.update(schema.players).set({ isActive: active ? 1 : 0, updatedAt: Date.now() }).where(eq(schema.players.id, id));
}

export class PhotoError extends Error {}

/**
 * Stores a photo in the private bucket. Requires the administrator's rights attestation.
 * The content type comes from the file's bytes, not from the upload's declared type.
 */
export async function attachPhoto(env: Env, db: Db, playerId: string, bytes: Uint8Array, attested: boolean): Promise<void> {
  if (!attested) throw new PhotoError('You must confirm you hold the rights to this photo.');
  if (bytes.length === 0) throw new PhotoError('The file is empty.');
  if (bytes.length > MAX_PHOTO_BYTES) throw new PhotoError('Photo must be 5 MB or smaller.');
  const type: PhotoType | null = sniffPhoto(bytes);
  if (!type) throw new PhotoError('Only JPEG, PNG or WebP images are accepted.');

  const ext = type === 'image/jpeg' ? 'jpg' : type === 'image/png' ? 'png' : 'webp';
  const key = `players/${playerId}/photo.${ext}`;
  await env.MEDIA_BUCKET.put(key, bytes, { httpMetadata: { contentType: type } });
  await db
    .update(schema.players)
    .set({ photoR2Key: key, photoContentType: type, photoRightsAttested: 1, updatedAt: Date.now() })
    .where(eq(schema.players.id, playerId));
}

/** Finds an active player whose stored name the post names. Exact name match, not fuzzy. */
export function matchPlayerByName<T extends { fullName: string }>(rows: T[], announcedName: string): T | null {
  return rows.find((r) => namedInSource(r.fullName, announcedName) && namedInSource(announcedName, r.fullName)) ?? null;
}
