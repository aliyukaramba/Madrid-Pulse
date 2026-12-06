import { describe, expect, it } from 'vitest';
import { extractOutputText } from '../src/ai/client';
import { createAIClient } from '../src/ai/client';
import type { Env } from '../src/env';

describe('extractOutputText', () => {
  it('reads the top-level output_text convenience field', () => {
    expect(extractOutputText({ output_text: '{"a":1}' })).toBe('{"a":1}');
  });

  it('falls back to the output message content', () => {
    const body = { output: [{ content: [{ type: 'output_text', text: '{"b":2}' }] }] };
    expect(extractOutputText(body)).toBe('{"b":2}');
  });

  it('returns null when no text is present', () => {
    expect(extractOutputText({ output: [] })).toBeNull();
  });
});

describe('mock AI client', () => {
  const env = { AI_MODE: 'mock' } as unknown as Env;

  it('is selected in mock mode and labels its output', async () => {
    const client = createAIClient(env);
    expect(client.mode).toBe('mock');
    const out = await client.classifyPost({ text: '[MOCK FIXTURE] Test', mediaTypes: [], postedAt: '2026-01-01T00:00:00Z', categories: [] });
    expect(out.model).toMatch(/^mock-/);
    expect((out.raw as { summary: string }).summary).toMatch(/^MOCK/);
  });

  it('never marks fixture posts as important', async () => {
    const out = await createAIClient(env).classifyPost({ text: '[MOCK FIXTURE] injury update', mediaTypes: [], postedAt: '', categories: [] });
    expect((out.raw as { important: boolean }).important).toBe(false);
  });
});
