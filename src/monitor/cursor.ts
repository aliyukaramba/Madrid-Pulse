// Pure helpers for X post IDs and the monitoring cursor. No I/O, so they are unit-tested directly.

/**
 * Compares two X post IDs. IDs are snowflake-style numeric strings, so a longer
 * string is larger, and equal-length strings compare lexicographically.
 * Returns <0, 0, or >0 like a standard comparator.
 */
export function compareTweetIds(a: string, b: string): number {
  if (!/^\d+$/.test(a) || !/^\d+$/.test(b)) {
    throw new Error(`Invalid X post ID: ${!/^\d+$/.test(a) ? a : b}`);
  }
  const x = a.replace(/^0+(?=\d)/, '');
  const y = b.replace(/^0+(?=\d)/, '');
  if (x.length !== y.length) return x.length - y.length;
  return x < y ? -1 : x > y ? 1 : 0;
}

/** The larger of the current cursor and any new IDs. Null when nothing is known yet. */
export function advanceCursor(current: string | null, ids: string[]): string | null {
  let best = current;
  for (const id of ids) {
    if (best === null || compareTweetIds(id, best) > 0) best = id;
  }
  return best;
}

/** Keeps only posts strictly newer than the cursor, sorted oldest first for ordered processing. */
export function selectNewPosts<T extends { id: string }>(posts: T[], cursor: string | null): T[] {
  return posts
    .filter((p) => cursor === null || compareTweetIds(p.id, cursor) > 0)
    .sort((a, b) => compareTweetIds(a.id, b.id));
}
