// Shared AI types and errors.

export type AIErrorKind = 'TRANSIENT' | 'PERMANENT' | 'CONFIG';

/** Classified failure from the model layer. TRANSIENT errors are retried by the queue. */
export class AIError extends Error {
  constructor(message: string, readonly kind: AIErrorKind, readonly httpStatus: number | null = null) {
    super(message);
    this.name = 'AIError';
  }
}

export interface ClassifyInput {
  text: string;
  mediaTypes: string[];
  postedAt: string;
  categories: readonly string[];
}

export interface ClassifyOutput {
  /** Raw model output, not yet trusted. Must be validated before use. */
  raw: unknown;
  model: string;
}

export interface AIClient {
  readonly mode: 'live' | 'mock';
  classifyPost(input: ClassifyInput): Promise<ClassifyOutput>;
}
