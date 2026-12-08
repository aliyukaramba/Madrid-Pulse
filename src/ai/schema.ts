// The classification contract. Zod validates every model response before it is used.
// JSON_SCHEMA is the same contract expressed for OpenAI's strict structured-output mode;
// keep the two in sync (tests check that every Zod enum appears in the JSON schema).
import { z } from 'zod';
import { NEWS_CATEGORIES } from '../db/schema';

export const POSITIONS = ['GK', 'DF', 'MF', 'FW'] as const;
export const TRANSFER_CONFIRMATIONS = ['OFFICIAL', 'REPORTED', 'NOT_APPLICABLE'] as const;

export const ClassificationSchema = z.object({
  important: z.boolean(),
  category: z.enum(NEWS_CATEGORIES),
  confidence: z.number().min(0).max(1),
  headline: z.string().min(1).max(120),
  players: z
    .array(
      z.object({
        name: z.string().min(2).max(80),
        position: z.enum(POSITIONS).nullable(),
      }),
    )
    .max(30),
  formation: z.string().min(3).max(10).nullable(),
  matchDetails: z.object({
    opponent: z.string().min(2).max(60).nullable(),
    competition: z.string().min(2).max(60).nullable(),
    kickoff: z.string().min(3).max(20).nullable(),
    stadium: z.string().min(2).max(60).nullable(),
    score: z.string().min(3).max(15).nullable(),
  }),
  transferConfirmation: z.enum(TRANSFER_CONFIRMATIONS),
  caption: z.string().min(1).max(280),
  generateGraphic: z.boolean(),
  summary: z.string().min(1).max(300),
  reason: z.string().min(1).max(300),
});

export type Classification = z.infer<typeof ClassificationSchema>;

/** OpenAI strict JSON schema. Every property is required; nullability is expressed with null in the type list. */
export const CLASSIFICATION_JSON_SCHEMA = {
  type: 'object',
  additionalProperties: false,
  required: [
    'important', 'category', 'confidence', 'headline', 'players', 'formation',
    'transferConfirmation', 'matchDetails', 'caption', 'generateGraphic', 'summary', 'reason',
  ],
  properties: {
    important: { type: 'boolean' },
    category: { type: 'string', enum: [...NEWS_CATEGORIES] },
    confidence: { type: 'number', minimum: 0, maximum: 1 },
    headline: { type: 'string' },
    players: {
      type: 'array',
      items: {
        type: 'object',
        additionalProperties: false,
        required: ['name', 'position'],
        properties: {
          name: { type: 'string' },
          position: { type: ['string', 'null'], enum: [...POSITIONS, null] },
        },
      },
    },
    formation: { type: ['string', 'null'] },
    matchDetails: {
      type: 'object',
      additionalProperties: false,
      required: ['opponent', 'competition', 'kickoff', 'stadium', 'score'],
      properties: {
        opponent: { type: ['string', 'null'] },
        competition: { type: ['string', 'null'] },
        kickoff: { type: ['string', 'null'] },
        stadium: { type: ['string', 'null'] },
        score: { type: ['string', 'null'] },
      },
    },
    transferConfirmation: { type: 'string', enum: [...TRANSFER_CONFIRMATIONS] },
    caption: { type: 'string' },
    generateGraphic: { type: 'boolean' },
    summary: { type: 'string' },
    reason: { type: 'string' },
  },
} as const;

export const SYSTEM_PROMPT = `You classify posts from a football club's official X account for an unofficial news monitor.

Rules:
- Use only facts stated in the post text. Never add players, scores, formations, injuries or transfer details that the text does not state.
- List a player only if the post names them. Copy the name as written in the post.
- Transfers: set transferConfirmation to OFFICIAL only if the club itself confirms the deal. Anything reported by others or hinted at is REPORTED. Never describe an unconfirmed transfer as completed.
- Injuries: report only what the post states. Do not add medical detail.
- Starting XI: list the eleven players only if the post names all eleven. Otherwise mark it not important or low confidence.
- Ordinary training photos, promotional or unrelated commercial posts, and engagement bait are not important.
- confidence is your certainty that the category and importance are right, from 0 to 1.
- caption is one short sentence in English that restates only what the post says. Do not add hashtags, emoji or opinions.
- matchDetails: copy opponent, competition, kickoff, stadium and score only when the post states them. Use null otherwise. Never guess a score or a time.
- Respond only with the JSON object described by the schema.`;
