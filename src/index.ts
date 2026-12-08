import { Hono } from 'hono';
import { getCookie, setCookie, deleteCookie } from 'hono/cookie';
import { z } from 'zod';
import { count, desc, eq, gte, inArray, isNotNull } from 'drizzle-orm';
import type { Env } from './env';
import { runMonitorTick } from './monitor/monitor';
import { classifyNews } from './ai/classify';
import { renderContent } from './graphics/job';
import { templateForCategory } from './graphics/templates';
import { createPlayer, updatePlayer, setPlayerActive, attachPhoto, parsePlayerForm, PhotoError } from './players/repo';
import { AIError } from './ai/types';
import { createXClient } from './x/client';
import { XApiError } from './x/types';
import { getDb, logEvent, type Db } from './db/client';
import * as schema from './db/schema';
import {
  SESSION_COOKIE,
  SESSION_TTL_MS,
  hashPassword,
  signSession,
  timingSafeEqual,
  verifyPassword,
  verifySession,
} from './auth';
import {
  NAV_ITEMS,
  accountPage,
  healthPage,
  loginPage,
  logsPage,
  overviewPage,
  placeholderPage,
  playersPage,
  graphicsPage,
  newsPage,
  connectionsPage,
  settingsPage,
  type OverviewData,
} from './ui/pages';
import { THEME_JS } from './ui/script';

const MAX_FAILED_LOGINS = 5;
const LOCKOUT_MS = 15 * 60 * 1000;
const MONITOR_INTERVAL_MS = 5 * 60 * 1000;

type SessionUser = { id: string; email: string; role: string; lastLoginAt: number | null };

const app = new Hono<{ Bindings: Env; Variables: { user: SessionUser } }>();

// Paths that do not require a signed-in session. Everything else is protected by default.
const PUBLIC_PATHS = new Set(['/', '/login', '/logout', '/api/health', '/internal/cron/monitor', '/static/theme.js']);

// ---------- Security headers ----------
app.use('*', async (c, next) => {
  await next();
  c.header('X-Content-Type-Options', 'nosniff');
  c.header('X-Frame-Options', 'DENY');
  c.header('Referrer-Policy', 'no-referrer');
  c.header('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
  c.header(
    'Content-Security-Policy',
    "default-src 'none'; script-src 'self'; style-src 'unsafe-inline'; img-src 'self'; form-action 'self'; base-uri 'none'; frame-ancestors 'none'",
  );
  c.header('Cache-Control', 'no-store');
});

// ---------- CSRF defence: state-changing browser requests must come from this origin ----------
app.use('*', async (c, next) => {
  if (c.req.method === 'POST' && !c.req.path.startsWith('/internal/')) {
    const origin = c.req.header('origin');
    const fetchSite = c.req.header('sec-fetch-site');
    const ownOrigin = new URL(c.req.url).origin;
    // Accept when the Origin matches this site, or when the browser itself reports a same-origin request.
    // Cross-site and missing-origin requests are rejected.
    const allowed = origin === ownOrigin || fetchSite === 'same-origin';
    if (!allowed) {
      return c.text(
        `Forbidden: sign-in must be sent from ${ownOrigin}. Received Origin: ${origin ?? '(none)'}, Sec-Fetch-Site: ${fetchSite ?? '(none)'}`,
        403,
      );
    }
  }
  await next();
});

// ---------- Session authentication (default-deny) ----------
app.use('*', async (c, next) => {
  // /internal/* endpoints authenticate with the CRON_SECRET bearer token inside each route.
  if (PUBLIC_PATHS.has(c.req.path) || c.req.path.startsWith('/internal/')) return next();

  const token = getCookie(c, SESSION_COOKIE);
  const userId = token ? await verifySession(token, c.env.AUTH_SECRET) : null;
  if (!userId) return c.redirect('/login');

  const row = await getDb(c.env.DB).select().from(schema.users).where(eq(schema.users.id, userId)).get();
  if (!row) return c.redirect('/login');

  c.set('user', { id: row.id, email: row.email, role: row.role, lastLoginAt: row.lastLoginAt });
  return next();
});

// ---------- Auth routes ----------
const LoginSchema = z.object({
  email: z.email().max(254),
  password: z.string().min(1).max(512),
});

app.get('/', (c) => c.redirect('/overview'));

app.get('/login', (c) => c.html(loginPage()));

app.post('/login', async (c) => {
  const body = await c.req.parseBody();
  const parsed = LoginSchema.safeParse({
    email: String(body.email ?? '').trim().toLowerCase(),
    password: String(body.password ?? ''),
  });
  if (!parsed.success) return c.html(loginPage('Enter a valid email and password.'), 400);

  const db = getDb(c.env.DB);
  const { email, password } = parsed.data;
  const user = await db.select().from(schema.users).where(eq(schema.users.email, email)).get();
  const now = Date.now();

  if (user?.lockedUntil && user.lockedUntil > now) {
    await logEvent(db, { level: 'WARN', event: 'AUTH_LOCKED_ATTEMPT', message: 'Login attempt while account locked', entityType: 'user', entityId: user.id });
    return c.html(loginPage('Too many failed attempts. Try again later.'), 429);
  }

  // Hash even for unknown emails so response timing does not reveal which accounts exist.
  let ok = false;
  if (user) {
    ok = await verifyPassword(password, user.passwordHash);
  } else {
    await hashPassword(password);
  }

  if (!ok) {
    if (user) {
      const failed = user.failedLoginCount + 1;
      await db
        .update(schema.users)
        .set({
          failedLoginCount: failed,
          lockedUntil: failed >= MAX_FAILED_LOGINS ? now + LOCKOUT_MS : null,
          updatedAt: now,
        })
        .where(eq(schema.users.id, user.id));
      await logEvent(db, { level: 'WARN', event: 'AUTH_LOGIN_FAILED', message: 'Failed sign-in', entityType: 'user', entityId: user.id, metadata: { failed } });
    }
    return c.html(loginPage('Invalid email or password.'), 401);
  }

  await db
    .update(schema.users)
    .set({ failedLoginCount: 0, lockedUntil: null, lastLoginAt: now, updatedAt: now })
    .where(eq(schema.users.id, user!.id));

  const token = await signSession(user!.id, c.env.AUTH_SECRET, now);
  setCookie(c, SESSION_COOKIE, token, {
    httpOnly: true,
    secure: new URL(c.req.url).protocol === 'https:',
    sameSite: 'Strict',
    path: '/',
    maxAge: SESSION_TTL_MS / 1000,
  });
  await logEvent(db, { level: 'INFO', event: 'AUTH_LOGIN_SUCCESS', message: 'Signed in', entityType: 'user', entityId: user!.id });
  return c.redirect('/overview');
});

app.post('/logout', (c) => {
  deleteCookie(c, SESSION_COOKIE, { path: '/' });
  return c.redirect('/login');
});

// ---------- Dashboard pages ----------
async function countRows(query: { get(): Promise<{ value: number } | undefined> }): Promise<number> {
  const row = await query.get();
  return row?.value ?? 0;
}

async function loadOverview(env: Env): Promise<OverviewData> {
  const db = getDb(env.DB);
  const now = Date.now();
  const since = now - 24 * 60 * 60 * 1000;

  const settings = await db.select().from(schema.automationSettings).where(eq(schema.automationSettings.id, 1)).get();
  const task = await db.select().from(schema.scheduledTasks).where(eq(schema.scheduledTasks.name, 'news_monitor')).get();
  const connections = await db.select().from(schema.apiConnections).all();

  const threshold = settings?.aiConfidenceThreshold ?? 0.9;

  const newsToday = await countRows(db.select({ value: count() }).from(schema.news).where(gte(schema.news.createdAt, since)));
  const importantNews = await countRows(
    db.select({ value: count() }).from(schema.news).where(gte(schema.news.importanceScore, threshold)),
  );
  const graphicsGenerated = await countRows(
    db.select({ value: count() }).from(schema.generatedContent).where(isNotNull(schema.generatedContent.imageR2Key)),
  );
  const tweetsPublished = await countRows(db.select({ value: count() }).from(schema.publishedPosts));
  const failedJobs = await countRows(
    db.select({ value: count() }).from(schema.queueJobs).where(inArray(schema.queueJobs.status, ['FAILED', 'DEAD'])),
  );
  const pendingJobs = await countRows(
    db.select({ value: count() }).from(schema.queueJobs).where(inArray(schema.queueJobs.status, ['PENDING', 'PROCESSING'])),
  );

  // Posts per day for the last seven days, bucketed in Africa/Lagos (UTC+1, no daylight saving).
  const LAGOS_OFFSET_MS = 60 * 60 * 1000;
  const weekAgo = now - 7 * 24 * 60 * 60 * 1000;
  const recent = await db
    .select({ createdAt: schema.news.createdAt })
    .from(schema.news)
    .where(gte(schema.news.createdAt, weekAgo))
    .all();
  const perDay = new Map<string, number>();
  for (const row of recent) {
    const key = new Date(row.createdAt + LAGOS_OFFSET_MS).toISOString().slice(0, 10);
    perDay.set(key, (perDay.get(key) ?? 0) + 1);
  }
  const newsByDay: { label: string; count: number }[] = [];
  for (let i = 6; i >= 0; i--) {
    const shifted = new Date(now - i * 24 * 60 * 60 * 1000 + LAGOS_OFFSET_MS);
    const key = shifted.toISOString().slice(0, 10);
    newsByDay.push({
      label: shifted.toLocaleDateString('en-GB', { weekday: 'short', timeZone: 'UTC' }),
      count: perDay.get(key) ?? 0,
    });
  }

  return {
    newsByDay,
    monitoringEnabled: settings?.monitoringEnabled === 1,
    publishingEnabled: settings?.publishingEnabled === 1,
    killSwitch: settings?.killSwitch === 1,
    lastCheckAt: task?.lastRunAt ?? null,
    lastCheckStatus: task?.lastStatus ?? null,
    nextCheckAt: settings?.monitoringEnabled === 1 ? Math.ceil((now + 1) / MONITOR_INTERVAL_MS) * MONITOR_INTERVAL_MS : null,
    newsToday,
    importantNews,
    graphicsGenerated,
    tweetsPublished,
    failedJobs,
    pendingJobs,
    connections: connections.map((c) => ({ provider: c.provider, status: c.status, lastError: c.lastError })),
  };
}

// Theme switcher script. Same-origin so the CSP can allow it without inline script.
app.get('/static/theme.js', (c) =>
  c.body(THEME_JS, 200, { 'Content-Type': 'text/javascript; charset=utf-8', 'Cache-Control': 'public, max-age=3600' }),
);

app.get('/overview', async (c) => {
  const data = await loadOverview(c.env);
  return c.html(overviewPage(data, c.get('user').email));
});

// Sections whose features arrive in later phases. Navigation and routes exist from Phase 1.
for (const item of NAV_ITEMS) {
  if (item.phase > 1) {
    app.get(item.href, (c) => c.html(placeholderPage(item.label, item.phase, item.href, c.get('user').email)));
  }
}

const SettingsSchema = z.object({
  monitoring_enabled: z.boolean(),
  publishing_enabled: z.boolean(),
  kill_switch: z.boolean(),
  daily_publish_limit: z.coerce.number().int().min(0).max(50),
  ai_confidence_threshold: z.coerce.number().min(0).max(1),
  max_retry_attempts: z.coerce.number().int().min(0).max(20),
});

const isChecked = (value: unknown) => value === '1' || value === 'on';

app.get('/settings', async (c) => {
  const s = await getDb(c.env.DB).select().from(schema.automationSettings).where(eq(schema.automationSettings.id, 1)).get();
  if (!s) return c.text('Automation settings row missing. Run migrations.', 500);
  return c.html(
    settingsPage(
      {
        monitoringEnabled: s.monitoringEnabled === 1,
        publishingEnabled: s.publishingEnabled === 1,
        killSwitch: s.killSwitch === 1,
        dailyPublishLimit: s.dailyPublishLimit,
        aiConfidenceThreshold: s.aiConfidenceThreshold,
        maxRetryAttempts: s.maxRetryAttempts,
      },
      c.get('user').email,
    ),
  );
});

app.post('/settings', async (c) => {
  const body = await c.req.parseBody();
  const parsed = SettingsSchema.safeParse({
    monitoring_enabled: isChecked(body.monitoring_enabled),
    publishing_enabled: isChecked(body.publishing_enabled),
    kill_switch: isChecked(body.kill_switch),
    daily_publish_limit: body.daily_publish_limit,
    ai_confidence_threshold: body.ai_confidence_threshold,
    max_retry_attempts: body.max_retry_attempts,
  });
  const user = c.get('user');
  if (!parsed.success) {
    return c.html(settingsPage(await currentSettingsView(c.env), user.email, 'Rejected: one or more values are out of range.'), 400);
  }

  const db = getDb(c.env.DB);
  const v = parsed.data;
  const now = Date.now();
  await db
    .update(schema.automationSettings)
    .set({
      monitoringEnabled: v.monitoring_enabled ? 1 : 0,
      publishingEnabled: v.publishing_enabled ? 1 : 0,
      killSwitch: v.kill_switch ? 1 : 0,
      dailyPublishLimit: v.daily_publish_limit,
      aiConfidenceThreshold: v.ai_confidence_threshold,
      maxRetryAttempts: v.max_retry_attempts,
      updatedAt: now,
    })
    .where(eq(schema.automationSettings.id, 1));

  await logEvent(db, {
    level: v.kill_switch ? 'WARN' : 'INFO',
    event: 'SETTINGS_UPDATED',
    message: v.kill_switch ? 'Settings saved with emergency kill switch ON' : 'Automation settings updated',
    entityType: 'user',
    entityId: user.id,
    metadata: { ...v },
  });
  return c.html(settingsPage(await currentSettingsView(c.env), user.email, 'Settings saved.'));
});

async function currentSettingsView(env: Env) {
  const s = await getDb(env.DB).select().from(schema.automationSettings).where(eq(schema.automationSettings.id, 1)).get();
  return {
    monitoringEnabled: s?.monitoringEnabled === 1,
    publishingEnabled: s?.publishingEnabled === 1,
    killSwitch: s?.killSwitch === 1,
    dailyPublishLimit: s?.dailyPublishLimit ?? 5,
    aiConfidenceThreshold: s?.aiConfidenceThreshold ?? 0.9,
    maxRetryAttempts: s?.maxRetryAttempts ?? 5,
  };
}

app.get('/news', async (c) => {
  const db = getDb(c.env.DB);
  const rows = await db.select().from(schema.news).orderBy(desc(schema.news.postedAt)).limit(100).all();
  const task = await db.select().from(schema.scheduledTasks).where(eq(schema.scheduledTasks.name, 'news_monitor')).get();
  return c.html(
    newsPage(rows, c.get('user').email, { lastStatus: task?.lastStatus ?? null, cursor: task?.cursor ?? null }),
  );
});

async function connectionsView(env: Env, email: string, message?: string) {
  const db = getDb(env.DB);
  const rows = await db.select().from(schema.apiConnections).all();
  return connectionsPage(rows, {
    email,
    mode: env.X_MODE,
    monitoredIdConfigured: Boolean(env.REAL_MADRID_ACCOUNT_ID),
    message,
  });
}

app.get('/connections', async (c) => c.html(await connectionsView(c.env, c.get('user').email)));

app.post('/connections/x/verify', async (c) => {
  const env = c.env;
  const user = c.get('user');
  const db = getDb(env.DB);
  const client = createXClient(env);
  const now = Date.now();
  try {
    const owner = await client.getOwnUser();
    const monitoredId = env.REAL_MADRID_ACCOUNT_ID;
    const monitored = monitoredId ? await client.getUser(monitoredId) : null;
    const status = client.mode === 'mock' ? 'MOCK' : 'CONNECTED';
    await db
      .update(schema.apiConnections)
      .set({
        status,
        accountId: owner.id,
        displayName: `@${owner.username}`,
        monitoredAccountId: monitored?.id ?? null,
        monitoredDisplayName: monitored ? `@${monitored.username}` : null,
        lastCheckedAt: now,
        lastError: monitored ? null : 'REAL_MADRID_ACCOUNT_ID is not set',
        rateLimitedUntil: null,
        updatedAt: now,
      })
      .where(eq(schema.apiConnections.provider, 'x'));
    await logEvent(db, {
      level: 'INFO',
      event: 'X_VERIFIED',
      message: `X connection verified (${client.mode})`,
      entityType: 'user',
      entityId: user.id,
      metadata: { owner: owner.username, monitored: monitored?.username ?? null },
    });
    return c.html(await connectionsView(env, user.email, 'X connection verified.'));
  } catch (err) {
    if (!(err instanceof XApiError)) throw err;
    const status = err.kind === 'RATE_LIMITED' ? 'RATE_LIMITED' : err.kind === 'CONFIG' ? 'NOT_CONNECTED' : 'ERROR';
    await db
      .update(schema.apiConnections)
      .set({ status, lastError: err.message, lastCheckedAt: now, updatedAt: now })
      .where(eq(schema.apiConnections.provider, 'x'));
    await logEvent(db, { level: 'ERROR', event: 'X_VERIFY_FAILED', message: err.message, metadata: { kind: err.kind } });
    return c.html(await connectionsView(env, user.email, `Verification failed: ${err.message}`), 502);
  }
});

// ---------- Player database (Phase 4) ----------
app.get('/players', async (c) => {
  const rows = await getDb(c.env.DB).select().from(schema.players).orderBy(schema.players.fullName).all();
  return c.html(playersPage(rows, c.get('user').email, c.req.query('msg') ?? undefined));
});

app.post('/players', async (c) => {
  const db = getDb(c.env.DB);
  const user = c.get('user');
  const body = await c.req.parseBody();
  let input;
  try {
    input = parsePlayerForm(body);
  } catch {
    return c.redirect('/players?msg=' + encodeURIComponent('Check the name, shirt number (1–99) and source.'));
  }
  const id = await createPlayer(db, input);
  await logEvent(db, { level: 'INFO', event: 'PLAYER_CREATED', message: `Player added: ${input.fullName}`, entityType: 'player', entityId: id, metadata: { by: user.id } });
  return c.redirect('/players');
});

app.post('/players/:id', async (c) => {
  const db = getDb(c.env.DB);
  const id = c.req.param('id');
  const body = await c.req.parseBody();
  let input;
  try {
    input = parsePlayerForm(body);
  } catch {
    return c.redirect('/players?msg=' + encodeURIComponent('Check the name, shirt number (1–99) and source.'));
  }
  await updatePlayer(db, id, input);
  await logEvent(db, { level: 'INFO', event: 'PLAYER_UPDATED', message: `Player updated: ${input.fullName}`, entityType: 'player', entityId: id, metadata: { by: c.get('user').id } });
  return c.redirect('/players');
});

app.post('/players/:id/active', async (c) => {
  const db = getDb(c.env.DB);
  const id = c.req.param('id');
  const body = await c.req.parseBody();
  const active = String(body.active) === '1';
  await setPlayerActive(db, id, active);
  await logEvent(db, { level: 'INFO', event: 'PLAYER_ACTIVE_CHANGED', message: active ? 'Player reactivated' : 'Player deactivated', entityType: 'player', entityId: id, metadata: { by: c.get('user').id } });
  return c.redirect('/players');
});

app.post('/players/:id/photo', async (c) => {
  const db = getDb(c.env.DB);
  const id = c.req.param('id');
  const body = await c.req.parseBody();
  const file = body.photo;
  if (!(file instanceof File)) return c.redirect('/players?msg=' + encodeURIComponent('Choose an image file.'));
  try {
    const bytes = new Uint8Array(await file.arrayBuffer());
    await attachPhoto(c.env, db, id, bytes, body.rights === '1');
    await logEvent(db, { level: 'INFO', event: 'PLAYER_PHOTO_UPLOADED', message: 'Authorised photo stored', entityType: 'player', entityId: id, metadata: { by: c.get('user').id } });
    return c.redirect('/players');
  } catch (err) {
    if (err instanceof PhotoError) return c.redirect('/players?msg=' + encodeURIComponent(err.message));
    throw err;
  }
});

// Private photo preview for signed-in administrators only.
app.get('/media/players/:id', async (c) => {
  const row = await getDb(c.env.DB).select().from(schema.players).where(eq(schema.players.id, c.req.param('id'))).get();
  if (!row?.photoR2Key || !row.photoRightsAttested || !row.photoContentType) return c.text('Not found', 404);
  const obj = await c.env.MEDIA_BUCKET.get(row.photoR2Key);
  if (!obj) return c.text('Not found', 404);
  return new Response(obj.body, { headers: { 'Content-Type': row.photoContentType, 'Cache-Control': 'private, no-store' } });
});

// ---------- Graphics (Phase 4) ----------
app.get('/graphics', async (c) => {
  const db = getDb(c.env.DB);
  const rows = await db
    .select({
      id: schema.generatedContent.id,
      category: schema.generatedContent.category,
      template: schema.generatedContent.template,
      status: schema.generatedContent.status,
      imageR2Key: schema.generatedContent.imageR2Key,
      errorMessage: schema.generatedContent.errorMessage,
      renderedAt: schema.generatedContent.renderedAt,
      headline: schema.news.text,
    })
    .from(schema.generatedContent)
    .innerJoin(schema.news, eq(schema.news.id, schema.generatedContent.newsId))
    .orderBy(desc(schema.generatedContent.createdAt))
    .limit(100)
    .all();
  return c.html(graphicsPage(rows.map((r) => ({ ...r, headline: r.headline.slice(0, 120) })), c.get('user').email, c.req.query('msg') ?? undefined));
});

// Creates the content row for a news item if needed, then queues the render.
app.post('/news/:id/graphic', async (c) => {
  const db = getDb(c.env.DB);
  const newsId = c.req.param('id');
  const news = await db.select().from(schema.news).where(eq(schema.news.id, newsId)).get();
  if (!news) return c.text('Not found', 404);
  if (!news.category || !templateForCategory(news.category)) {
    return c.redirect('/news?msg=' + encodeURIComponent('This category has no graphic template.'));
  }
  let content = await db.select().from(schema.generatedContent).where(eq(schema.generatedContent.newsId, newsId)).get();
  if (!content) {
    const ts = Date.now();
    const id = crypto.randomUUID();
    await db.insert(schema.generatedContent).values({ id, newsId, category: news.category, status: 'DRAFT', captionLanguage: 'en', createdAt: ts, updatedAt: ts });
    content = await db.select().from(schema.generatedContent).where(eq(schema.generatedContent.id, id)).get();
  }
  await c.env.GRAPHICS_QUEUE.send({ type: 'render', contentId: content!.id });
  return c.redirect('/graphics?msg=' + encodeURIComponent('Graphic queued for rendering.'));
});

app.post('/graphics/:id/render', async (c) => {
  const db = getDb(c.env.DB);
  const id = c.req.param('id');
  const row = await db.select().from(schema.generatedContent).where(eq(schema.generatedContent.id, id)).get();
  if (!row) return c.text('Not found', 404);
  // Clearing renderedAt lets the job run again (regenerate).
  await db.update(schema.generatedContent).set({ renderedAt: null, updatedAt: Date.now() }).where(eq(schema.generatedContent.id, id));
  await c.env.GRAPHICS_QUEUE.send({ type: 'render', contentId: id });
  return c.redirect('/graphics?msg=' + encodeURIComponent('Regeneration queued.'));
});

// Private graphic preview for signed-in administrators only.
app.get('/media/graphics/:id', async (c) => {
  const row = await getDb(c.env.DB).select().from(schema.generatedContent).where(eq(schema.generatedContent.id, c.req.param('id'))).get();
  if (!row?.imageR2Key) return c.text('Not found', 404);
  const obj = await c.env.MEDIA_BUCKET.get(row.imageR2Key);
  if (!obj) return c.text('Not found', 404);
  return new Response(obj.body, { headers: { 'Content-Type': 'image/png', 'Cache-Control': 'private, no-store' } });
});

// Recovery and testing: render one content row synchronously (bearer-protected).
app.post('/internal/jobs/render/:id', async (c) => {
  if (!c.env.CRON_SECRET) return c.json({ error: 'CRON_SECRET not configured' }, 503);
  if (!(await cronAuthorised(c.req.raw, c.env))) return c.json({ error: 'Unauthorized' }, 401);
  const outcome = await renderContent(c.env, c.req.param('id'));
  return c.json({ outcome }, 200);
});

app.get('/logs', async (c) => {
  const rows = await getDb(c.env.DB)
    .select()
    .from(schema.processingLogs)
    .orderBy(desc(schema.processingLogs.createdAt))
    .limit(200)
    .all();
  return c.html(logsPage(rows, c.get('user').email));
});

app.get('/account', (c) => {
  const user = c.get('user');
  return c.html(accountPage(user.email, user.role, user.lastLoginAt));
});

app.get('/health', async (c) => {
  const checks: { name: string; ok: boolean; detail: string }[] = [];
  try {
    await c.env.DB.prepare('SELECT 1').first();
    checks.push({ name: 'D1 database', ok: true, detail: 'Query succeeded' });
  } catch (err) {
    checks.push({ name: 'D1 database', ok: false, detail: String(err) });
  }
  try {
    await c.env.MEDIA_BUCKET.list({ limit: 1 });
    checks.push({ name: 'R2 bucket', ok: true, detail: 'List succeeded (private bucket)' });
  } catch (err) {
    checks.push({ name: 'R2 bucket', ok: false, detail: String(err) });
  }
  checks.push({ name: 'Queues', ok: true, detail: 'Producer bindings present (consumers arrive in later phases)' });
  checks.push({
    name: 'OpenAI key',
    ok: Boolean(c.env.OPENAI_API_KEY),
    detail: c.env.OPENAI_API_KEY ? 'Secret configured' : 'Not configured (mock mode only)',
  });
  checks.push({
    name: 'X API credentials',
    ok: Boolean(c.env.X_BEARER_TOKEN && c.env.X_ACCESS_TOKEN),
    detail: c.env.X_BEARER_TOKEN ? 'Configured (not yet verified against X)' : 'Not configured',
  });
  return c.html(healthPage(checks, c.get('user').email));
});

// ---------- Public / machine endpoints ----------
app.get('/api/health', async (c) => {
  let dbOk = true;
  try {
    await c.env.DB.prepare('SELECT 1').first();
  } catch {
    dbOk = false;
  }
  return c.json({ status: dbOk ? 'ok' : 'degraded', environment: c.env.ENVIRONMENT, time: new Date().toISOString() }, dbOk ? 200 : 503);
});

// Bearer-token check for machine endpoints. Fails closed when CRON_SECRET is unset.
async function cronAuthorised(req: Request, env: Env): Promise<boolean> {
  const expectedSecret = env.CRON_SECRET;
  if (!expectedSecret) return false;
  const header = req.headers.get('authorization') ?? '';
  const presented = header.startsWith('Bearer ') ? header.slice(7) : '';
  const enc = new TextEncoder();
  return timingSafeEqual(enc.encode(presented), enc.encode(expectedSecret));
}

app.post('/internal/cron/monitor', async (c) => {
  if (!c.env.CRON_SECRET) return c.json({ error: 'CRON_SECRET not configured' }, 503);
  if (!(await cronAuthorised(c.req.raw, c.env))) return c.json({ error: 'Unauthorized' }, 401);
  const result = await runMonitorTick(c.env, 'http');
  return c.json(result, 200);
});

// Recovery and testing: classify up to N stored posts that are still DISCOVERED.
app.post('/internal/jobs/classify-pending', async (c) => {
  if (!c.env.CRON_SECRET) return c.json({ error: 'CRON_SECRET not configured' }, 503);
  if (!(await cronAuthorised(c.req.raw, c.env))) return c.json({ error: 'Unauthorized' }, 401);
  const limit = Math.min(Number(c.req.query('limit') ?? 10) || 10, 50);
  const pending = await getDb(c.env.DB)
    .select({ id: schema.news.id })
    .from(schema.news)
    .where(eq(schema.news.status, 'DISCOVERED'))
    .limit(limit)
    .all();
  const outcomes: Record<string, number> = {};
  for (const row of pending) {
    try {
      const outcome = await classifyNews(c.env, row.id);
      outcomes[outcome] = (outcomes[outcome] ?? 0) + 1;
    } catch {
      outcomes.TRANSIENT_ERROR = (outcomes.TRANSIENT_ERROR ?? 0) + 1;
    }
  }
  return c.json({ processed: pending.length, outcomes }, 200);
});

const GraphicsMessageSchema = z.object({ type: z.literal('render'), contentId: z.string().min(1).max(64) });

async function handleGraphicsBatch(batch: MessageBatch<unknown>, env: Env): Promise<void> {
  for (const msg of batch.messages) {
    const parsed = GraphicsMessageSchema.safeParse(msg.body);
    if (!parsed.success) {
      await logEvent(getDb(env.DB), { level: 'ERROR', event: 'QUEUE_MESSAGE_INVALID', message: 'Dropped malformed graphics queue message' });
      msg.ack();
      continue;
    }
    try {
      await renderContent(env, parsed.data.contentId);
      msg.ack();
    } catch {
      // Storage or network failure: retry with backoff. Render failures are recorded, not thrown.
      msg.retry({ delaySeconds: 60 });
    }
  }
}

const QueueMessageSchema = z.object({ type: z.literal('classify'), newsId: z.string().min(1).max(64) });

export default {
  fetch: app.fetch,
  async queue(batch: MessageBatch<unknown>, env: Env): Promise<void> {
    if (batch.queue === 'madridpulse-graphics') return handleGraphicsBatch(batch, env);
    for (const msg of batch.messages) {
      const parsed = QueueMessageSchema.safeParse(msg.body);
      if (!parsed.success) {
        // Malformed message: acknowledge so it does not retry forever.
        await logEvent(getDb(env.DB), { level: 'ERROR', event: 'QUEUE_MESSAGE_INVALID', message: 'Dropped malformed AI queue message' });
        msg.ack();
        continue;
      }
      try {
        await classifyNews(env, parsed.data.newsId);
        msg.ack();
      } catch (err) {
        if (err instanceof AIError && err.kind === 'TRANSIENT') {
          msg.retry({ delaySeconds: 30 });
        } else {
          msg.ack();
        }
      }
    }
  },
  async scheduled(_controller: ScheduledController, env: Env, ctx: ExecutionContext): Promise<void> {
    ctx.waitUntil(runMonitorTick(env, 'cron'));
  },
} satisfies ExportedHandler<Env>;
