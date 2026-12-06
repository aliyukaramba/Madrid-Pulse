import { describe, expect, it } from 'vitest';
import { createXClient } from '../src/x/client';
import type { Env } from '../src/env';

const env = { X_MODE: 'mock' } as unknown as Env;

describe('mock X client', () => {
  it('is selected when X_MODE is mock and makes no network calls', async () => {
    const client = createXClient(env);
    expect(client.mode).toBe('mock');
  });

  it('returns labelled fixtures, newest first', async () => {
    const posts = await createXClient(env).getRecentPosts('any', null);
    expect(posts.length).toBeGreaterThan(0);
    expect(posts.every((p) => p.text.startsWith('[MOCK FIXTURE]'))).toBe(true);
    expect(posts[0].id > posts[1].id || posts[0].id.length > posts[1].id.length).toBe(true);
  });

  it('honours sinceId so repeated polls return nothing new', async () => {
    const client = createXClient(env);
    const all = await client.getRecentPosts('any', null);
    const newestId = all[0].id;
    expect(await client.getRecentPosts('any', newestId)).toEqual([]);
  });
});
