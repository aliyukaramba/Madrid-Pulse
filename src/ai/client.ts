// AI clients. LiveOpenAIClient calls the Responses API with strict structured output.
// MockAIClient makes no network calls and labels everything it produces.
import type { Env } from '../env';
import { AIError, type AIClient, type ClassifyInput, type ClassifyOutput } from './types';
import { CLASSIFICATION_JSON_SCHEMA, SYSTEM_PROMPT } from './schema';

const OPENAI_URL = 'https://api.openai.com/v1/responses';
const REQUEST_TIMEOUT_MS = 30_000;

/** Pulls the text output out of a Responses API body. Exported for tests. */
export function extractOutputText(body: unknown): string | null {
  const b = body as { output_text?: unknown; output?: Array<{ content?: Array<{ type?: string; text?: unknown }> }> };
  if (typeof b.output_text === 'string') return b.output_text;
  for (const item of b.output ?? []) {
    for (const part of item.content ?? []) {
      if (part.type === 'output_text' && typeof part.text === 'string') return part.text;
    }
  }
  return null;
}

class LiveOpenAIClient implements AIClient {
  readonly mode = 'live' as const;
  constructor(private readonly env: Env) {}

  async classifyPost(input: ClassifyInput): Promise<ClassifyOutput> {
    const apiKey = this.env.OPENAI_API_KEY;
    const model = this.env.OPENAI_TEXT_MODEL;
    if (!apiKey) throw new AIError('OPENAI_API_KEY is not configured', 'CONFIG');
    if (!model) throw new AIError('OPENAI_TEXT_MODEL is not configured', 'CONFIG');

    const res = await fetch(OPENAI_URL, {
      method: 'POST',
      headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model,
        instructions: SYSTEM_PROMPT,
        input: JSON.stringify({
          post_text: input.text,
          media_types: input.mediaTypes,
          posted_at: input.postedAt,
          allowed_categories: input.categories,
        }),
        text: {
          format: {
            type: 'json_schema',
            name: 'news_classification',
            strict: true,
            schema: CLASSIFICATION_JSON_SCHEMA,
          },
        },
        store: false,
      }),
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    });

    const bodyText = await res.text();
    if (res.status === 429 || res.status >= 500) {
      throw new AIError(`OpenAI unavailable (HTTP ${res.status})`, 'TRANSIENT', res.status);
    }
    if (!res.ok) {
      throw new AIError(`OpenAI rejected request (HTTP ${res.status}): ${bodyText.slice(0, 200)}`, 'PERMANENT', res.status);
    }

    let parsedBody: unknown;
    try {
      parsedBody = JSON.parse(bodyText);
    } catch {
      throw new AIError('OpenAI returned non-JSON body', 'TRANSIENT', res.status);
    }
    const outputText = extractOutputText(parsedBody);
    if (outputText === null) throw new AIError('OpenAI response contained no output text', 'PERMANENT', res.status);

    let raw: unknown;
    try {
      raw = JSON.parse(outputText);
    } catch {
      throw new AIError('Model output was not valid JSON', 'PERMANENT', res.status);
    }
    return { raw, model };
  }
}

// ---------- Mock ----------
// Keyword rules only. The mock never invents players, scores or transfers.
class MockAIClient implements AIClient {
  readonly mode = 'mock' as const;

  async classifyPost(input: ClassifyInput): Promise<ClassifyOutput> {
    const t = input.text.toLowerCase();
    const isFixture = input.text.startsWith('[MOCK FIXTURE]');
    const category = t.includes('injur') ? 'INJURY_UPDATE' : t.includes('starting') ? 'STARTING_XI' : 'OTHER';
    const important = category !== 'OTHER' && !isFixture;
    return {
      model: 'mock-classifier-v1',
      raw: {
        important,
        category,
        confidence: important ? 0.95 : 0.4,
        headline: `[MOCK] ${category.replace(/_/g, ' ').toLowerCase()}`,
        players: [],
        formation: null,
        transferConfirmation: 'NOT_APPLICABLE',
        caption: `[MOCK] ${input.text.slice(0, 200)}`,
        generateGraphic: important,
        summary: 'MOCK classification: keyword rules only, no model call.',
        reason: important ? 'Mock keyword match' : 'Mock: no keyword match or fixture post',
      },
    };
  }
}

export function createAIClient(env: Env): AIClient {
  return env.AI_MODE === 'live' ? new LiveOpenAIClient(env) : new MockAIClient();
}
