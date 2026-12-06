// Shared X types. Field names are our own; the client maps X's response shape into these.

export interface XUser {
  id: string;
  username: string;
  name: string;
}

export interface XMedia {
  type: string; // 'photo' | 'video' | 'animated_gif' | ...
  url: string | null;
}

export interface XPost {
  id: string; // X post IDs are numeric strings; never convert to Number.
  text: string;
  createdAt: string; // ISO 8601
  authorId: string;
  media: XMedia[];
}

export type XErrorKind = 'RATE_LIMITED' | 'AUTH' | 'TRANSIENT' | 'PERMANENT' | 'CONFIG';

/** Thrown for every X failure, classified so callers can decide whether to retry. */
export class XApiError extends Error {
  constructor(
    message: string,
    readonly kind: XErrorKind,
    readonly httpStatus: number | null = null,
    /** Epoch ms when a rate-limit window resets, when X says so. */
    readonly resetAt: number | null = null,
  ) {
    super(message);
    this.name = 'XApiError';
  }
}

/** Maps an HTTP failure from X to an error kind. */
export function classifyHttpError(status: number, body: string, resetHeader: string | null): XApiError {
  const snippet = body.slice(0, 200);
  if (status === 429) {
    const resetSeconds = resetHeader ? Number(resetHeader) : NaN;
    const resetAt = Number.isFinite(resetSeconds) ? resetSeconds * 1000 : null;
    return new XApiError('X rate limit reached', 'RATE_LIMITED', status, resetAt);
  }
  if (status === 401 || status === 403) {
    return new XApiError(`X rejected credentials (HTTP ${status}): ${snippet}`, 'AUTH', status);
  }
  if (status >= 500) {
    return new XApiError(`X server error (HTTP ${status})`, 'TRANSIENT', status);
  }
  return new XApiError(`X request failed (HTTP ${status}): ${snippet}`, 'PERMANENT', status);
}
