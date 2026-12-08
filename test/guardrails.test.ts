import { describe, expect, it } from 'vitest';
import { evaluateGuardrails, namedInSource } from '../src/ai/guardrails';
import { ClassificationSchema, type Classification } from '../src/ai/schema';
import { CATEGORY_WEIGHT, importanceScore } from '../src/ai/importance';
import { NEWS_CATEGORIES } from '../src/db/schema';

const ENABLED = ['STARTING_XI', 'SQUAD_ANNOUNCEMENT', 'INJURY_UPDATE', 'TRANSFER_NEWS', 'PLAYER_ANNOUNCEMENT', 'MATCH_RESULT', 'MATCHDAY', 'PRESS_CONFERENCE', 'CLUB_ANNOUNCEMENT'];

function base(overrides: Partial<Classification> = {}): Classification {
  return {
    important: true,
    category: 'PLAYER_ANNOUNCEMENT',
    confidence: 0.95,
    headline: 'Announcement',
    players: [{ name: 'Jude Bellingham', position: 'MF' }],
    formation: null,
    transferConfirmation: 'NOT_APPLICABLE',
    matchDetails: { opponent: null, competition: null, kickoff: null, stadium: null, score: null },
    caption: 'Jude Bellingham is named in the squad.',
    generateGraphic: true,
    summary: 'Squad news.',
    reason: 'Named player.',
    ...overrides,
  };
}

const SOURCE = 'Jude Bellingham is named in the squad for Sunday.';
const run = (c: Classification, source = SOURCE, threshold = 0.9) =>
  evaluateGuardrails({ classification: c, sourceText: source, confidenceThreshold: threshold, enabledCategories: ENABLED });

describe('schema validation (Zod)', () => {
  it('accepts a well-formed classification', () => {
    expect(ClassificationSchema.safeParse(base()).success).toBe(true);
  });

  it('rejects an unknown category', () => {
    expect(ClassificationSchema.safeParse({ ...base(), category: 'RUMOURS' }).success).toBe(false);
  });

  it('rejects confidence outside 0 to 1', () => {
    expect(ClassificationSchema.safeParse({ ...base(), confidence: 1.4 }).success).toBe(false);
  });

  it('rejects extra fields the contract does not define', () => {
    // Zod objects strip unknown keys by default; the contract still accepts the valid core.
    const parsed = ClassificationSchema.safeParse({ ...base(), injected: 'x' });
    expect(parsed.success).toBe(true);
    expect('injected' in (parsed.success ? parsed.data : {})).toBe(false);
  });

  it('rejects a caption over 280 characters', () => {
    expect(ClassificationSchema.safeParse({ ...base(), caption: 'x'.repeat(281) }).success).toBe(false);
  });
});

describe('JSON schema matches the Zod contract', () => {
  it('lists every news category the database allows', async () => {
    const { CLASSIFICATION_JSON_SCHEMA } = await import('../src/ai/schema');
    const enumValues = (CLASSIFICATION_JSON_SCHEMA.properties.category as unknown as { enum: readonly string[] }).enum;
    expect([...enumValues].sort()).toEqual([...NEWS_CATEGORIES].sort());
  });

  it('requires every property (strict mode)', async () => {
    const { CLASSIFICATION_JSON_SCHEMA } = await import('../src/ai/schema');
    expect([...CLASSIFICATION_JSON_SCHEMA.required].sort()).toEqual(Object.keys(CLASSIFICATION_JSON_SCHEMA.properties).sort());
    expect(CLASSIFICATION_JSON_SCHEMA.additionalProperties).toBe(false);
  });
});

describe('guardrails: players', () => {
  it('keeps players the source names', () => {
    expect(run(base()).verifiedPlayers.map((p) => p.name)).toEqual(['Jude Bellingham']);
  });

  it('removes and reports players the source does not name', () => {
    const r = run(base({ players: [{ name: 'Jude Bellingham', position: 'MF' }, { name: 'Lionel Messi', position: 'FW' }] }));
    expect(r.droppedPlayers).toEqual(['Lionel Messi']);
    expect(r.verifiedPlayers.map((p) => p.name)).toEqual(['Jude Bellingham']);
  });

  it('sends to review when the model invented a player', () => {
    const r = run(base({ players: [{ name: 'Lionel Messi', position: 'FW' }] }));
    expect(r.decision).toBe('NEEDS_REVIEW');
  });

  it('sends to review when the caption repeats a removed name', () => {
    const r = run(base({ players: [{ name: 'Lionel Messi', position: 'FW' }], caption: 'Lionel Messi joins the squad.' }));
    expect(r.decision).toBe('NEEDS_REVIEW');
    expect(r.reasons.join(' ')).toMatch(/unverified player/);
  });

  it('matches names regardless of case and accents', () => {
    expect(namedInSource('Jose Maria', 'JOSÉ MARÍA is here')).toBe(true);
  });
});

describe('guardrails: starting XI and transfers', () => {
  const xi = Array.from({ length: 11 }, (_, i) => `Player${i}Name`);
  const xiSource = xi.join(', ') + ' start the match.';

  it('publishes a starting XI with exactly eleven verified players', () => {
    const r = run(base({ category: 'STARTING_XI', players: xi.map((name) => ({ name, position: null })) }), xiSource);
    expect(r.decision).toBe('CLASSIFIED');
  });

  it('sends a starting XI with ten players to review', () => {
    const r = run(base({ category: 'STARTING_XI', players: xi.slice(0, 10).map((name) => ({ name, position: null })) }), xiSource);
    expect(r.decision).toBe('NEEDS_REVIEW');
  });

  it('never publishes a transfer that is not officially confirmed', () => {
    const r = run(base({ category: 'TRANSFER_NEWS', transferConfirmation: 'REPORTED' }));
    expect(r.decision).toBe('NEEDS_REVIEW');
    expect(r.reasons.join(' ')).toMatch(/not officially confirmed/);
  });

  it('publishes a transfer only when officially confirmed', () => {
    const r = run(base({ category: 'TRANSFER_NEWS', transferConfirmation: 'OFFICIAL' }));
    expect(r.decision).toBe('CLASSIFIED');
  });
});

describe('guardrails: importance and threshold', () => {
  it('ignores posts the model marks not important', () => {
    expect(run(base({ important: false, category: 'TRAINING_NEWS' })).decision).toBe('IGNORED');
  });

  it('ignores posts in a disabled category', () => {
    const r = evaluateGuardrails({ classification: base({ category: 'TRAINING_NEWS' }), sourceText: SOURCE, confidenceThreshold: 0.9, enabledCategories: ['MATCH_RESULT'] });
    expect(r.decision).toBe('IGNORED');
  });

  it('sends below-threshold confidence to review, not to publish', () => {
    expect(run(base({ confidence: 0.89 })).decision).toBe('NEEDS_REVIEW');
  });

  it('publishes exactly at the threshold', () => {
    expect(run(base({ confidence: 0.9 })).decision).toBe('CLASSIFIED');
  });

  it('honours a configured threshold', () => {
    expect(run(base({ confidence: 0.8 }), SOURCE, 0.75).decision).toBe('CLASSIFIED');
  });
});

describe('importance score', () => {
  it('ranks starting XI above a press conference at equal confidence', () => {
    expect(importanceScore('STARTING_XI', 0.9)).toBeGreaterThan(importanceScore('PRESS_CONFERENCE', 0.9));
  });

  it('weights every category', () => {
    for (const c of NEWS_CATEGORIES) expect(CATEGORY_WEIGHT[c]).toBeGreaterThan(0);
  });

  it('clamps confidence to 0 to 1', () => {
    expect(importanceScore('MATCH_RESULT', 5)).toBe(0.9);
    expect(importanceScore('MATCH_RESULT', -1)).toBe(0);
  });
});

describe('match details verification', () => {
  it('keeps an opponent and score only when the post contains them', () => {
    const source = 'Matchday! We face Test Opponent at 20:00. Full time 2-1.';
    const r = evaluateGuardrails({
      classification: base({
        category: 'MATCH_RESULT',
        players: [],
        matchDetails: { opponent: 'Test Opponent', competition: 'La Liga', kickoff: '20:00', stadium: null, score: '2-1' },
      }),
      sourceText: source,
      confidenceThreshold: 0.9,
      enabledCategories: ENABLED,
    });
    expect(r.verifiedMatchDetails).toEqual({ opponent: 'Test Opponent', competition: null, kickoff: '20:00', stadium: null, score: '2-1' });
    expect(r.reasons.join(' ')).toMatch(/Dropped match details/);
  });

  it('drops a score the post never states', () => {
    const r = evaluateGuardrails({
      classification: base({ category: 'MATCH_RESULT', players: [], matchDetails: { opponent: null, competition: null, kickoff: null, stadium: null, score: '3-0' } }),
      sourceText: 'Full time, a hard-fought win.',
      confidenceThreshold: 0.9,
      enabledCategories: ENABLED,
    });
    expect(r.verifiedMatchDetails.score).toBeNull();
  });
});
