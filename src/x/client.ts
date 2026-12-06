// X API client. Two implementations behind one interface:
//   - LiveXClient: calls api.x.com with the bearer token (reads) or OAuth 1.0a (owner context).
//   - MockXClient: MOCK MODE. Returns clearly-labelled fixtures and makes no network calls.
// Select with X_MODE. Mock data is never presented as real news.

import type { Env } from '../env';
import { oauth1Authorization } from './oauth1';
import { XApiError, classifyHttpError, type XPost, type XUser } from './types';
import { compareTweetIds } from '../monitor/cursor';

export interface XClient {
  readonly mode: 'live' | 'mock';
  /** Public lookup of any account by its numeric ID (app-only bearer token). */
  getUser(id: string): Promise<XUser>;
  /** The owner's own account (OAuth 1.0a user context). */
  getOwnUser(): Promise<XUser>;
  /** Posts newer than sinceId, newest first. Replies and retweets excluded. */
  getRecentPosts(accountId: string, sinceId: string | null): Promise<XPost[]>;
}

const API_BASE = 'https://api.x.com/2';
const REQUEST_TIMEOUT_MS = 10_000;

// ---------- Live ----------
class LiveXClient implements XClient {
  readonly mode = 'live' as const;
  constructor(private readonly env: Env) {}

  private async bearerGet(path: string, params: Record<string, string>): Promise<unknown> {
    const token = this.env.X_BEARER_TOKEN;
    if (!token) throw new XApiError('X_BEARER_TOKEN is not configured', 'CONFIG');
    const url = new URL(API_BASE + path);
    for (const [k, v] of Object.entries(params)) url.searchParams.set(k, v);
    const res = await fetch(url, {
      headers: { Authorization: `Bearer ${token}` },
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    });
    return this.parse(res);
  }

  private async userContextGet(path: string, params: Record<string, string>): Promise<unknown> {
    const { X_API_KEY, X_API_SECRET, X_ACCESS_TOKEN, X_ACCESS_SECRET } = this.env;
    if (!X_API_KEY || !X_API_SECRET || !X_ACCESS_TOKEN || !X_ACCESS_SECRET) {
      throw new XApiError('OAuth 1.0a owner credentials are not fully configured', 'CONFIG');
    }
    const url = API_BASE + path;
    const authorization = await oauth1Authorization({
      method: 'GET',
      url,
      query: params,
      consumerKey: X_API_KEY,
      consumerSecret: X_API_SECRET,
      token: X_ACCESS_TOKEN,
      tokenSecret: X_ACCESS_SECRET,
    });
    const full = new URL(url);
    for (const [k, v] of Object.entries(params)) full.searchParams.set(k, v);
    const res = await fetch(full, {
      headers: { Authorization: authorization },
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    });
    return this.parse(res);
  }

  private async parse(res: Response): Promise<unknown> {
    const text = await res.text();
    if (!res.ok) throw classifyHttpError(res.status, text, res.headers.get('x-rate-limit-reset'));
    try {
      return JSON.parse(text);
    } catch {
      throw new XApiError('X returned non-JSON response', 'TRANSIENT', res.status);
    }
  }

  async getUser(id: string): Promise<XUser> {
    const body = (await this.bearerGet(`/users/${encodeURIComponent(id)}`, { 'user.fields': 'username,name' })) as {
      data?: { id: string; username: string; name: string };
    };
    if (!body.data) throw new XApiError(`No X account found for ID ${id}`, 'PERMANENT', 404);
    return { id: body.data.id, username: body.data.username, name: body.data.name };
  }

  async getOwnUser(): Promise<XUser> {
    const body = (await this.userContextGet('/users/me', { 'user.fields': 'username,name' })) as {
      data?: { id: string; username: string; name: string };
    };
    if (!body.data) throw new XApiError('X returned no owner account', 'PERMANENT');
    return { id: body.data.id, username: body.data.username, name: body.data.name };
  }

  async getRecentPosts(accountId: string, sinceId: string | null): Promise<XPost[]> {
    const params: Record<string, string> = {
      max_results: '10',
      exclude: 'retweets,replies',
      'tweet.fields': 'created_at,author_id,attachments',
      expansions: 'attachments.media_keys',
      'media.fields': 'type,url,preview_image_url',
    };
    if (sinceId) params.since_id = sinceId;

    const body = (await this.bearerGet(`/users/${encodeURIComponent(accountId)}/tweets`, params)) as {
      data?: Array<{
        id: string;
        text: string;
        created_at?: string;
        author_id?: string;
        attachments?: { media_keys?: string[] };
      }>;
      includes?: { media?: Array<{ media_key: string; type: string; url?: string; preview_image_url?: string }> };
    };

    const mediaByKey = new Map((body.includes?.media ?? []).map((m) => [m.media_key, m]));
    return (body.data ?? []).map((t) => ({
      id: t.id,
      text: t.text,
      createdAt: t.created_at ?? new Date(0).toISOString(),
      authorId: t.author_id ?? accountId,
      media: (t.attachments?.media_keys ?? []).map((k) => {
        const m = mediaByKey.get(k);
        return { type: m?.type ?? 'unknown', url: m?.url ?? m?.preview_image_url ?? null };
      }),
    }));
  }
}

// ---------- Mock ----------
// Fixtures are deliberately generic and labelled. They are not football news.
const MOCK_ACCOUNT: XUser = { id: 'mock-official-1', username: 'MOCK_official_account', name: 'MOCK official account (fixture)' };
const MOCK_OWNER: XUser = { id: 'mock-owner-1', username: 'MOCK_owner_account', name: 'MOCK owner account (fixture)' };
const MOCK_POSTS: XPost[] = [
  {
    id: '1000000000000000001',
    text: '[MOCK FIXTURE] Test post 1. Not a real announcement.',
    createdAt: '2026-01-01T10:00:00.000Z',
    authorId: MOCK_ACCOUNT.id,
    media: [],
  },
  {
    id: '1000000000000000002',
    text: '[MOCK FIXTURE] Test post 2. Not a real announcement.',
    createdAt: '2026-01-01T11:00:00.000Z',
    authorId: MOCK_ACCOUNT.id,
    media: [{ type: 'photo', url: 'https://example.invalid/mock-fixture.jpg' }],
  },
];

class MockXClient implements XClient {
  readonly mode = 'mock' as const;

  async getUser(id: string): Promise<XUser> {
    return { ...MOCK_ACCOUNT, id };
  }

  async getOwnUser(): Promise<XUser> {
    return MOCK_OWNER;
  }

  async getRecentPosts(_accountId: string, sinceId: string | null): Promise<XPost[]> {
    return MOCK_POSTS.filter((p) => !sinceId || compareTweetIds(p.id, sinceId) > 0).sort((a, b) =>
      compareTweetIds(b.id, a.id),
    );
  }
}

export function createXClient(env: Env): XClient {
  return env.X_MODE === 'live' ? new LiveXClient(env) : new MockXClient();
}
