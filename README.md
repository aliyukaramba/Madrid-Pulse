# MadridPulse AI

Automated Real Madrid news intelligence and X publishing platform, built to run on Cloudflare Workers.

> **Unofficial.** MadridPulse AI is an independent fan-run tool. It is not affiliated with, endorsed by, or operated by Real Madrid CF.

## Status: Phase 1 (foundation) — complete

| Phase | Scope | Status |
|---|---|---|
| 1 | Project init, Cloudflare config, D1 schema + migrations, authentication, admin dashboard shell, health, audit logs | **Done** |
| 2 | X API connection (OAuth 1.0a + bearer), official account verification by ID, news monitoring, duplicate detection, news feed, mock X mode | **Done (live X path untested against the real API)** |
| 3 | AI classification (Zod-validated), guardrails, importance scoring, draft captions, mock AI mode | **Done (live OpenAI path untested against the real API)** |
| 4 | Player database, graphic templates (SVG to PNG), R2 storage, authorised photos, AI backgrounds | **Built; render path verified locally in workerd. Live image-model call not yet verified (no network access to OpenAI from the build sandbox)** |
| 5 | X media upload, automatic publishing, publishing history, retry handling | Not started |
| 6 | Cron automation, queue consumers, security hardening, test suite, production deploy | Not started |

Phase 2 adds: an X client with live and mock modes, a monitor that stores new posts from the official account by numeric ID, a replay-safe cursor, duplicate detection on the unique `x_post_id`, a News Feed page, and an API Connections page with a verify action.

What works today: sign-in with password hashing and account lockout, protected dashboard routes (default-deny), CSRF origin checks, secure session cookies, the Overview / Automation Settings / Activity Logs / Health / Account pages, the global kill switch, a five-minute cron heartbeat, a cron-authenticated HTTP endpoint, and a fully migrated D1 schema.

What does **not** exist yet: AI classification, importance scoring, graphics, and publishing. The live X path has not been exercised against api.x.com in this build (no credentials were available); mock mode is what has been run end to end. Those sections show "Phase N" placeholders on purpose. The app will not post anything to X until those phases are built and explicitly enabled.

### Deviations from the master prompt (Phase 1)

- **Dashboard rendering.** The prompt asks for Next.js or a React app with shadcn/ui. Phase 1 uses server-rendered HTML with inline CSS, served from the Worker. That keeps the admin surface small, avoids a client bundle, and keeps secrets off the client. A React frontend can replace `src/ui/pages.ts` in a later phase without changing the API.
- **Drizzle.** `src/db/schema.ts` gives typed queries. The migrations in `migrations/` are hand-written SQL, and Wrangler applies them. Keep the two in sync whenever the schema changes.
- **Mock modes.** Mock X exists (`X_MODE=mock`, the default in `wrangler.jsonc`). Its fixtures are labelled `[MOCK FIXTURE]` and are never presented as news. A mock OpenAI client arrives in Phase 3.

## Architecture (target)

```
X (official account) ──cron */5──► monitor ──► D1 (news, dedupe)
                                              │
                         NEWS_QUEUE ──► AI_QUEUE ──► GRAPHICS_QUEUE ──► R2 (private + public delivery)
                                              │
                                        PUBLISH_QUEUE ──► X media upload ──► X post ──► published_posts
```

Each queue gets its own consumer and dead-letter queue (`madridpulse-dlq`) in Phase 6. Phase 1 creates the producer bindings only.

## Project layout

```
wrangler.jsonc            Worker, D1, R2, queues, cron, non-secret vars
migrations/0001_init.sql  Full schema, constraints, indexes, seed rows
src/index.ts              Hono app: auth, routes, cron/scheduled handler
src/auth.ts               PBKDF2 password hashing, HMAC session tokens
src/env.ts                Typed bindings and configuration
src/db/schema.ts          Drizzle schema (mirrors the migration)
src/db/client.ts          D1 client and audit-log helper
src/ui/pages.ts           Server-rendered dashboard
scripts/create-admin.mjs  Prints SQL to create the admin user
test/auth.test.ts         Unit tests for hashing, sessions, helpers
.env.example              Every variable, marked SECRET or VAR
```

## Local development

Requirements: Node.js 22+, a Cloudflare account (for D1/R2/Queues), and Wrangler (installed as a dev dependency).

```bash
npm install
npm run typecheck
npm test

# 1. Local D1 database with the migration applied
npm run db:migrate:local

# 2. Create the admin user (password comes from the environment, not argv)
ADMIN_PASSWORD='use-a-passphrase-of-12+-characters' npm run admin:hash -- you@example.com > /tmp/admin.sql
npx wrangler d1 execute madridpulse-db --local --file /tmp/admin.sql

# 3. Local secrets: copy .env.example to .dev.vars and fill in AUTH_SECRET and CRON_SECRET at minimum
cp .env.example .dev.vars

npm run dev
# Open http://localhost:8787/login
```

Generate the two required secrets with:

```bash
openssl rand -base64 32   # AUTH_SECRET
openssl rand -base64 32   # CRON_SECRET
```

## Cloudflare deployment

```bash
# 1. Authenticate
npx wrangler login

# 2. Create resources
npx wrangler d1 create madridpulse-db          # copy the printed database_id into wrangler.jsonc
npx wrangler r2 bucket create madridpulse-media
npx wrangler queues create madridpulse-news
npx wrangler queues create madridpulse-ai
npx wrangler queues create madridpulse-graphics
npx wrangler queues create madridpulse-publish
npx wrangler queues create madridpulse-dlq

# 3. Apply migrations to production D1
npm run db:migrate:remote

# 4. Set secrets (you will be prompted for each value; none are written to disk)
npx wrangler secret put AUTH_SECRET
npx wrangler secret put CRON_SECRET
npx wrangler secret put OPENAI_API_KEY         # needed from Phase 3
npx wrangler secret put X_API_KEY              # needed from Phase 2
npx wrangler secret put X_API_SECRET
npx wrangler secret put X_ACCESS_TOKEN
npx wrangler secret put X_ACCESS_SECRET
npx wrangler secret put X_BEARER_TOKEN

# 5. Set non-secret vars in wrangler.jsonc: ADMIN_EMAIL, R2_PUBLIC_BASE_URL,
#    OPENAI_TEXT_MODEL, OPENAI_IMAGE_MODEL, X_ACCOUNT_ID, REAL_MADRID_ACCOUNT_ID

# 6. Create the admin user in production
ADMIN_PASSWORD='...' npm run admin:hash -- you@example.com > /tmp/admin.sql
npx wrangler d1 execute madridpulse-db --remote --file /tmp/admin.sql

# 7. Deploy
npm run deploy
```

Cron (`*/5 * * * *`) is declared in `wrangler.jsonc` and activates on deploy. Publishing stays off until you turn it on in **Automation Settings**.

### Secrets vs. bindings

| Kind | Where | Examples |
|---|---|---|
| Secret | `wrangler secret put` | `AUTH_SECRET`, `CRON_SECRET`, `OPENAI_API_KEY`, all `X_*` credentials |
| Binding | `wrangler.jsonc` `d1_databases`, `r2_buckets`, `queues` | `DB`, `MEDIA_BUCKET`, `*_QUEUE` |
| Var | `wrangler.jsonc` `vars` | `ADMIN_EMAIL`, model names, account IDs, `R2_PUBLIC_BASE_URL` |

API credentials never go in D1. The `api_connections` table records status and error text only.

### Verifying a deployment

```bash
curl -s https://<your-worker>/api/health
curl -s -X POST -H "Authorization: Bearer $CRON_SECRET" https://<your-worker>/internal/cron/monitor
```

The first should return `{"status":"ok",...}`. The second should return `{"skipped":false,...}` and log a heartbeat. A request without the bearer token returns 401.

## X API notes

- Posting uses OAuth 1.0a user context (owner's account).
- Reading the official account uses an app-level bearer token and the numeric account ID (`REAL_MADRID_ACCOUNT_ID`), not the username.
- X API access is paid and tiered. Check the current tier, rate limits and pricing at developer.x.com before enabling Phase 2. Do not assume a free tier can read timelines or post media.
- The app will never scrape X or use browser automation.

## Phase 2: X monitoring

**Mock mode (default, no X calls):** `X_MODE=mock` in `wrangler.jsonc`. The monitor reads two labelled fixtures.

**Live mode:** set `X_MODE=live` and provide `X_BEARER_TOKEN` (reads the official timeline) and the four OAuth 1.0a secrets (owner context, `/users/me`). Set `REAL_MADRID_ACCOUNT_ID` to the official account's numeric ID. Do not use the username.

How the monitor behaves:

- Calls `GET /2/users/:id/tweets` with `since_id` set to the stored cursor. Retweets and replies are excluded.
- Each new post is inserted with `ON CONFLICT (x_post_id) DO NOTHING`. Duplicates are logged and skipped.
- The cursor only moves forward, and only if every post in the batch was stored. A failed post is retried on the next tick.
- HTTP 429 sets `rate_limited_until` from `x-rate-limit-reset`, and monitoring pauses until then.
- Auth and config errors mark the connection `ERROR` and are logged. The monitor does not retry them in a loop.

Verify the connections with **API Connections → Verify X connection** (or check `wrangler tail` for `X_VERIFIED`).

Local end-to-end check in mock mode:

```bash
npm run db:migrate:local
npm run dev
curl -X POST -H "Authorization: Bearer $CRON_SECRET" http://localhost:8787/internal/cron/monitor
# first call: discovered 2; second call: fetched 0
```

X access is paid and tiered. Confirm your tier can read the timeline before enabling `live`.

## Phase 3: AI classification

Each new post is queued on `AI_QUEUE`. The queue consumer classifies it and writes one of three outcomes:

- **CLASSIFIED**: important, in an enabled category, at or above the confidence threshold (default 0.90). Gets a draft caption.
- **NEEDS_REVIEW**: below threshold, a Starting XI without exactly 11 verified players, an unconfirmed transfer, or a caption that names a player the source doesn't mention. Gets a draft caption for a human to check.
- **IGNORED**: not important, or in a disabled category. No caption.

Model output is never trusted. It is validated by Zod, then checked by deterministic guardrails (`src/ai/guardrails.ts`). Players the source post does not name are removed and flagged.

**Mock mode (default):** `AI_MODE=mock`. Keyword rules only, every output labelled `[MOCK]`.

**Live mode:** set `AI_MODE=live`, `OPENAI_API_KEY`, and `OPENAI_TEXT_MODEL` (a model you have access to). Calls use the Responses API with strict JSON-schema output.

Recovery and testing without the queue:

```bash
curl -X POST -H "Authorization: Bearer $CRON_SECRET" "http://localhost:8787/internal/jobs/classify-pending?limit=10"
```

This classifies up to 10 posts still in DISCOVERED and returns the outcome counts. Replaying it is safe.

Errors: transient failures (OpenAI 429 or 5xx) return the post to the queue for retry. Permanent failures mark it FAILED with the reason.

## Phase 4: players and graphics

**Player database** (`/players`): add, edit, deactivate and reactivate players. Each player has a name, position, shirt number and a source. A photo can be uploaded only with the rights box ticked. Files are checked by their bytes (JPEG, PNG or WebP, up to 5 MB), and stored in the private bucket. Photos are shown only to signed-in administrators.

**Graphics** (`/graphics`): six templates, each rendered from verified data only.

| Template | Used for | Size |
|---|---|---|
| Starting XI | STARTING_XI | 1080×1350 |
| Squad | SQUAD_ANNOUNCEMENT | 1080×1350 |
| Matchday | MATCHDAY | 1200×675 |
| Match result | MATCH_RESULT | 1200×675 |
| Player | PLAYER_ANNOUNCEMENT | 1200×675 |
| Injury | INJURY_UPDATE | 1200×675 |

How rendering works: templates are written as SVG (`src/graphics/templates.ts`). Resvg (WASM) converts them to PNG, using bundled Inter TTF fonts. The PNG is stored at `graphics/<contentId>.png` in the private bucket, and the key is saved in D1.

Rules that apply to every graphic:

- A player is drawn with a photo only if the database has an authorised photo for an exact name match. Otherwise the card shows initials on a navy tile. No portrait is ever generated.
- Match details (opponent, competition, kick-off, stadium, score) appear only when the post text contains them. The classifier returns them, and guardrails remove any that the text doesn't support.
- Names and captions are escaped, so post text cannot inject markup.

Triggers: "Create graphic" on a news row queues a render on `GRAPHICS_QUEUE`. "Regenerate" in the library does the same. Rendering is idempotent: a row that already has a render is skipped unless it's regenerated.

**AI backgrounds:** when `AI_MODE=live`, each template's background is generated once with `OPENAI_IMAGE_MODEL` and cached in R2 under `backgrounds/`. The prompt forbids people, faces, text and crests, and a dark overlay keeps text readable. If generation fails, or no key is set, the card uses the gradient, and the render still completes. The request shape follows OpenAI's Images API, but it has not been tested against the live service.

**Bundle and runtime limits:** the Worker bundle is about 1.9 MB gzipped, under the free plan's 3 MB limit, but rendering uses significant CPU time. Run the render queue on a paid Workers plan, where CPU limits are much higher.

## Production security checklist

Phase 1 covers the first group. Items marked *later* depend on phases not built yet.

- [x] Passwords hashed with PBKDF2-SHA256 (100k iterations), constant-time comparison
- [x] Account lockout after 5 failed sign-ins (15 minutes)
- [x] Default-deny authentication: every route except the public list requires a valid session
- [x] Session cookies: `HttpOnly`, `Secure` on HTTPS, `SameSite=Strict`, 8-hour lifetime, HMAC-signed
- [x] CSRF defence: POST requests must carry a matching `Origin` header
- [x] Security headers: CSP (`default-src 'none'`), `X-Frame-Options: DENY`, HSTS, `nosniff`, `no-referrer`, `no-store`
- [x] Cron endpoint requires a bearer token and fails closed when `CRON_SECRET` is unset
- [x] Audit log for sign-ins, failed sign-ins, and settings changes
- [x] Emergency kill switch in the settings table, checked before any publishing (enforced in Phase 5)
- [x] No secrets in D1 or in client-side code
- [ ] *Later:* rate limiting on sign-in by IP (Cloudflare Rate Limiting rule recommended)
- [ ] *Later:* session revocation list (sessions are stateless and expire after 8 hours)
- [ ] *Later:* queue message validation and idempotency enforcement in consumers
- [ ] *Later:* rotate `AUTH_SECRET` and `CRON_SECRET` periodically; each rotation signs out all sessions
- [ ] *Later:* enable a Cloudflare WAF managed ruleset on the production zone

## Commands

| Command | Purpose |
|---|---|
| `npm run dev` | Local Worker with local D1, R2 and queues |
| `npm run typecheck` | TypeScript check (strict) |
| `npm test` | Unit tests |
| `npm run db:migrate:local` / `:remote` | Apply migrations |
| `npm run admin:hash` | Print SQL to create the admin user |
| `npm run deploy` | Deploy to Cloudflare |
