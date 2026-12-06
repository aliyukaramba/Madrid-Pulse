// OAuth 1.0a request signing (HMAC-SHA1) for X user-context endpoints.
// WebCrypto only, so it runs in Workers and in Node tests.

/** RFC 3986 percent-encoding, as OAuth 1.0a requires (stricter than encodeURIComponent). */
export function percentEncode(value: string): string {
  return encodeURIComponent(value).replace(/[!'()*]/g, (c) => '%' + c.charCodeAt(0).toString(16).toUpperCase());
}

export interface OAuth1Credentials {
  consumerKey: string;
  consumerSecret: string;
  token: string;
  tokenSecret: string;
}

export interface OAuth1SignInput extends OAuth1Credentials {
  method: string;
  /** URL without query string. */
  url: string;
  /** Query-string parameters. */
  query?: Record<string, string>;
  /** Form-encoded body parameters (only for application/x-www-form-urlencoded). */
  body?: Record<string, string>;
  nonce?: string;
  timestamp?: string;
}

/** Builds the signature base string per RFC 5849 section 3.4.1. Exported for tests. */
export function buildSignatureBase(input: {
  method: string;
  url: string;
  query?: Record<string, string>;
  body?: Record<string, string>;
  oauthParams: Record<string, string>;
}): string {
  const all: [string, string][] = [];
  for (const source of [input.query ?? {}, input.body ?? {}, input.oauthParams]) {
    for (const [k, v] of Object.entries(source)) all.push([percentEncode(k), percentEncode(v)]);
  }
  all.sort(([ak, av], [bk, bv]) => (ak === bk ? (av < bv ? -1 : av > bv ? 1 : 0) : ak < bk ? -1 : 1));
  const normalized = all.map(([k, v]) => `${k}=${v}`).join('&');
  return [input.method.toUpperCase(), percentEncode(input.url), percentEncode(normalized)].join('&');
}

async function hmacSha1Base64(key: string, data: string): Promise<string> {
  const cryptoKey = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(key),
    { name: 'HMAC', hash: 'SHA-1' },
    false,
    ['sign'],
  );
  const sig = await crypto.subtle.sign('HMAC', cryptoKey, new TextEncoder().encode(data));
  let binary = '';
  for (const b of new Uint8Array(sig)) binary += String.fromCharCode(b);
  return btoa(binary);
}

/** Returns the Authorization header value ("OAuth k=\"v\", ..."). */
export async function oauth1Authorization(input: OAuth1SignInput): Promise<string> {
  const oauthParams: Record<string, string> = {
    oauth_consumer_key: input.consumerKey,
    oauth_nonce: input.nonce ?? crypto.randomUUID().replace(/-/g, ''),
    oauth_signature_method: 'HMAC-SHA1',
    oauth_timestamp: input.timestamp ?? String(Math.floor(Date.now() / 1000)),
    oauth_token: input.token,
    oauth_version: '1.0',
  };
  const base = buildSignatureBase({ ...input, oauthParams });
  const signingKey = `${percentEncode(input.consumerSecret)}&${percentEncode(input.tokenSecret)}`;
  const signature = await hmacSha1Base64(signingKey, base);

  const headerParams: Record<string, string> = { ...oauthParams, oauth_signature: signature };
  const parts = Object.keys(headerParams)
    .sort()
    .map((k) => `${percentEncode(k)}="${percentEncode(headerParams[k])}"`);
  return `OAuth ${parts.join(', ')}`;
}
