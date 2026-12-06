// Worker bindings and configuration. Secrets are set with `wrangler secret put`;
// everything else lives in wrangler.jsonc `vars`. See README "Secrets vs. bindings".
export interface Env {
  // Bindings
  DB: D1Database;
  MEDIA_BUCKET: R2Bucket;
  NEWS_QUEUE: Queue;
  AI_QUEUE: Queue;
  GRAPHICS_QUEUE: Queue;
  PUBLISH_QUEUE: Queue;

  // Secrets (wrangler secret put)
  AUTH_SECRET: string;
  CRON_SECRET: string;
  OPENAI_API_KEY?: string;
  X_API_KEY?: string;
  X_API_SECRET?: string;
  X_ACCESS_TOKEN?: string;
  X_ACCESS_SECRET?: string;
  X_BEARER_TOKEN?: string;

  // Vars (wrangler.jsonc)
  ENVIRONMENT: string;
  /** 'mock' serves fixture data with no X calls; 'live' calls the X API. */
  X_MODE: 'live' | 'mock';
  /** 'mock' returns deterministic, labelled classifications with no OpenAI calls. */
  AI_MODE: 'live' | 'mock';
  R2_PUBLIC_BASE_URL: string;
  OPENAI_TEXT_MODEL: string;
  OPENAI_IMAGE_MODEL: string;
  ADMIN_EMAIL: string;
  X_ACCOUNT_ID: string;
  REAL_MADRID_ACCOUNT_ID: string;
}
