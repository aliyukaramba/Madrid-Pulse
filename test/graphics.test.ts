import { describe, expect, it } from 'vitest';
import { buildTemplate, templateForCategory, SPECS, type PlayerCard, type TemplateName } from '../src/graphics/templates';
import { renderPng, ensureResvg } from '../src/graphics/render';
import { readFileSync } from 'node:fs';
import { sniffPhoto, toDataUrl, MAX_PHOTO_BYTES } from '../src/graphics/sniff';
import { matchPlayerByName } from '../src/players/repo';

const PNG_MAGIC = [0x89, 0x50, 0x4e, 0x47];
const dims = (b: Uint8Array) => {
  const view = new DataView(b.buffer, b.byteOffset, b.byteLength);
  return { width: view.getUint32(16), height: view.getUint32(20) };
};

const players: PlayerCard[] = Array.from({ length: 11 }, (_, i) => ({
  name: `Player Number ${i + 1}`,
  position: i === 0 ? 'GK' : i < 5 ? 'DF' : i < 8 ? 'MF' : 'FW',
  shirtNumber: i + 1,
  photoDataUrl: null, // typographic fallback; never a generated portrait
}));

const sample = {
  headline: 'Starting XI',
  caption: 'Test caption',
  opponent: 'Test Opponent',
  competition: 'Test Competition',
  kickoff: '20:00',
  stadium: 'Test Stadium',
  score: '2-1',
  formation: '4-3-3',
  dateLabel: '7 Dec 2026',
  players,
  injuryNote: 'Test injury note',
};

describe('template mapping', () => {
  it('maps every graphic category and leaves others without a template', () => {
    expect(templateForCategory('STARTING_XI')).toBe('STARTING_XI');
    expect(templateForCategory('SQUAD_ANNOUNCEMENT')).toBe('SQUAD');
    expect(templateForCategory('INJURY_UPDATE')).toBe('INJURY');
    expect(templateForCategory('TRAINING_NEWS')).toBeNull();
    expect(templateForCategory('OTHER')).toBeNull();
  });
});

describe('rendering', () => {
  const names: TemplateName[] = ['STARTING_XI', 'SQUAD', 'MATCHDAY', 'MATCH_RESULT', 'PLAYER', 'INJURY'];
  const resvgBytes = () => readFileSync('node_modules/@resvg/resvg-wasm/index_bg.wasm');

  it.each(names)('renders %s to a PNG of the template size', async (name) => {
    await ensureResvg(resvgBytes());
    const png = await renderPng(buildTemplate(name, sample), SPECS[name].width);
    expect(Array.from(png.slice(0, 4))).toEqual(PNG_MAGIC);
    expect(dims(png)).toEqual({ width: SPECS[name].width, height: SPECS[name].height });
  }, 60_000);

  it('escapes markup in names and captions', async () => {
    await ensureResvg(resvgBytes());
    const svg = buildTemplate('PLAYER', { headline: '<script>x</script>', caption: '<img src=x>', players: [] });
    expect(svg).not.toContain('<script>');
    expect(svg).not.toContain('<img src=x>');
    expect(svg).toContain('&lt;SCRIPT&gt;');
  });

  it('renders a placeholder without a photo and does not invent one', async () => {
    await ensureResvg((await import('node:fs')).readFileSync('node_modules/@resvg/resvg-wasm/index_bg.wasm'));
    const png = await renderPng(buildTemplate('PLAYER', { headline: 'Signing', players: [{ name: 'Test Name', position: 'FW', shirtNumber: null, photoDataUrl: null }] }), 1200);
    expect(png.length).toBeGreaterThan(1000);
  }, 60_000);
});

describe('photo validation', () => {
  it('recognises JPEG, PNG and WebP by their bytes', () => {
    expect(sniffPhoto(new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0, 0, 0, 0]))).toBe('image/jpeg');
    expect(sniffPhoto(new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))).toBe('image/png');
    const webp = new Uint8Array([0x52, 0x49, 0x46, 0x46, 0, 0, 0, 0, 0x57, 0x45, 0x42, 0x50]);
    expect(sniffPhoto(webp)).toBe('image/webp');
  });

  it('rejects other content, including a renamed file', () => {
    expect(sniffPhoto(new TextEncoder().encode('<svg onload="x"></svg>'))).toBeNull();
    expect(sniffPhoto(new Uint8Array([0x25, 0x50, 0x44, 0x46]))).toBeNull();
  });

  it('builds a data URL with the detected type', () => {
    expect(toDataUrl(new Uint8Array([0x89, 0x50]), 'image/png').startsWith('data:image/png;base64,')).toBe(true);
  });

  it('caps the size at 5 MB', () => {
    expect(MAX_PHOTO_BYTES).toBe(5 * 1024 * 1024);
  });
});

describe('player matching', () => {
  const rows = [{ fullName: 'Jude Bellingham', id: '1' }, { fullName: 'Vinicius Junior', id: '2' }];

  it('matches an announced name exactly, ignoring case and accents', () => {
    expect(matchPlayerByName(rows, 'jude BELLINGHAM')?.id).toBe('1');
  });

  it('does not match a partial name, which could be a different player', () => {
    expect(matchPlayerByName(rows, 'Jude')).toBeNull();
  });

  it('returns null for an unknown player', () => {
    expect(matchPlayerByName(rows, 'Lionel Messi')).toBeNull();
  });
});

describe('AI background', () => {
  it('uses a portrait background for the Starting XI and squad, landscape otherwise', async () => {
    const { backgroundKey } = await import('../src/graphics/background');
    expect(backgroundKey('STARTING_XI')).toBe('backgrounds/STARTING_XI-portrait.png');
    expect(backgroundKey('MATCH_RESULT')).toBe('backgrounds/MATCH_RESULT-landscape.png');
  });

  it('returns null in mock mode without calling the network', async () => {
    const { getBackground } = await import('../src/graphics/background');
    const env = { AI_MODE: 'mock' } as unknown as import('../src/env').Env;
    expect(await getBackground(env, 'PLAYER')).toBeNull();
  });

  it('places the artwork behind a dark overlay when one is supplied', () => {
    const svg = buildTemplate('MATCH_RESULT', { headline: 'Result', score: '2-1', background: 'data:image/png;base64,AAAA' });
    expect(svg).toContain('href="data:image/png;base64,AAAA"');
    expect(svg).toContain('fill-opacity="0.6"');
  });

  it('falls back to the gradient when no background is supplied', () => {
    const svg = buildTemplate('MATCH_RESULT', { headline: 'Result', score: '2-1' });
    expect(svg).not.toContain('<image');
    expect(svg).toContain('fill="url(#bg)"');
  });
});
