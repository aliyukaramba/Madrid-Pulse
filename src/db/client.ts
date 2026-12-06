import { drizzle } from 'drizzle-orm/d1';
import * as schema from './schema';

export function getDb(d1: D1Database) {
  return drizzle(d1, { schema });
}

export type Db = ReturnType<typeof getDb>;

/** Writes an audit / processing log row. Never throws: logging must not break a request. */
export async function logEvent(
  db: Db,
  entry: {
    level: 'DEBUG' | 'INFO' | 'WARN' | 'ERROR';
    event: string;
    message: string;
    entityType?: string;
    entityId?: string;
    metadata?: Record<string, unknown>;
  },
): Promise<void> {
  try {
    await db.insert(schema.processingLogs).values({
      id: crypto.randomUUID(),
      level: entry.level,
      event: entry.event,
      message: entry.message,
      entityType: entry.entityType ?? null,
      entityId: entry.entityId ?? null,
      metadataJson: entry.metadata ? JSON.stringify(entry.metadata) : null,
      createdAt: Date.now(),
    });
  } catch (err) {
    console.error(JSON.stringify({ level: 'ERROR', event: 'LOG_WRITE_FAILED', error: String(err) }));
  }
}
