// AI-generated background artwork. The prompt forbids people, faces, text, logos and crests.
// Generated once per template and orientation, then cached in the private bucket.
// Any failure returns null, so the graphic falls back to the gradient and still renders.
import type { Env } from '../env';
import { sniffPhoto, toDataUrl } from './sniff';
import type { TemplateName } from './templates';

const IMAGES_URL = 'https://api.openai.com/v1/images/generations';
const TIMEOUT_MS = 60_000;

export const BACKGROUND_PROMPT =
  'Dramatic night football stadium atmosphere: floodlights, empty tiered stands, soft haze, ' +
  'dark navy and black tones with warm gold highlights. Cinematic, clean, modern sports-media look. ' +
  'No people, no faces, no players, no text, no letters, no numbers, no logos, no crests, no badges.';

function orientation(template: TemplateName): 'portrait' | 'landscape' {
  return template === 'STARTING_XI' || template === 'SQUAD' ? 'portrait' : 'landscape';
}

export function backgroundKey(template: TemplateName): string {
  return `backgrounds/${template}-${orientation(template)}.png`;
}

/** Returns a data URL for the template's background, or null when none is available. */
export async function getBackground(env: Env, template: TemplateName): Promise<string | null> {
  if (env.AI_MODE !== 'live') return null; // mock mode: gradient only, no calls
  const key = backgroundKey(template);

  try {
    const cached = await env.MEDIA_BUCKET.get(key);
    if (cached) {
      const bytes = new Uint8Array(await cached.arrayBuffer());
      const type = sniffPhoto(bytes);
      if (type) return toDataUrl(bytes, type);
    }
    if (!env.OPENAI_API_KEY || !env.OPENAI_IMAGE_MODEL) return null;

    const size = orientation(template) === 'portrait' ? '1024x1536' : '1536x1024';
    const res = await fetch(IMAGES_URL, {
      method: 'POST',
      headers: { Authorization: `Bearer ${env.OPENAI_API_KEY}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ model: env.OPENAI_IMAGE_MODEL, prompt: BACKGROUND_PROMPT, size, n: 1 }),
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    if (!res.ok) return null;

    const body = (await res.json()) as { data?: { b64_json?: string }[] };
    const b64 = body.data?.[0]?.b64_json;
    if (!b64) return null;

    const bin = atob(b64);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    const type = sniffPhoto(bytes);
    if (!type) return null;

    await env.MEDIA_BUCKET.put(key, bytes, { httpMetadata: { contentType: type } });
    return toDataUrl(bytes, type);
  } catch {
    return null;
  }
}
