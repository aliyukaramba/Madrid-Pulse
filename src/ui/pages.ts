// Server-rendered admin dashboard (Phase 1). Plain HTML + CSS, no client bundle,
// so no secret or data ever reaches client-side JavaScript beyond what the page renders.

export const NAV_ITEMS = [
  { href: '/overview', label: 'Overview', phase: 1 },
  { href: '/news', label: 'Live News Feed', phase: 1 },
  { href: '/content', label: 'AI Content Studio', phase: 3 },
  { href: '/graphics', label: 'Graphics Library', phase: 1 },
  { href: '/published', label: 'Published Posts', phase: 5 },
  { href: '/players', label: 'Player Database', phase: 1 },
  { href: '/settings', label: 'Automation Settings', phase: 1 },
  { href: '/connections', label: 'API Connections', phase: 1 },
  { href: '/logs', label: 'Activity Logs', phase: 1 },
  { href: '/account', label: 'Account Settings', phase: 1 },
] as const;

export function esc(value: unknown): string {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

const STYLES = `
:root {
  color-scheme: light dark;
  --bg: #f4f6fa; --surface: #ffffff; --ink: #0b1d3a; --muted: #5a6780;
  --line: #dfe4ee; --gold: #b8912a; --navy: #0b1d3a; --ok: #15803d; --warn: #b45309; --bad: #b91c1c;
  --shadow: 0 1px 2px rgba(11,29,58,.06), 0 4px 14px rgba(11,29,58,.06);
}
@media (prefers-color-scheme: dark) {
  :root:not([data-theme="light"]) {
    --bg: #05101f; --surface: #0c1d36; --ink: #f2f5fb; --muted: #97a6c2;
    --line: #1c3354; --gold: #e0b84a; --navy: #0c1d36; --ok: #4ade80; --warn: #fbbf24; --bad: #f87171;
    --shadow: 0 1px 2px rgba(0,0,0,.4);
  }
}
:root[data-theme="dark"] {
  --bg: #05101f; --surface: #0c1d36; --ink: #f2f5fb; --muted: #97a6c2;
  --line: #1c3354; --gold: #e0b84a; --navy: #0c1d36; --ok: #4ade80; --warn: #fbbf24; --bad: #f87171;
}
* { box-sizing: border-box; }
body { margin: 0; font: 15px/1.5 system-ui, -apple-system, "Segoe UI", Roboto, sans-serif; background: var(--bg); color: var(--ink); }
a { color: var(--gold); text-decoration: none; }
.shell { display: grid; grid-template-columns: 240px 1fr; min-height: 100vh; }
.sidebar { background: var(--navy); color: #fff; padding: 20px 14px; border-right: 3px solid var(--gold); }
.brand { font-weight: 800; letter-spacing: .04em; font-size: 17px; padding: 4px 10px 18px; }
.brand span { color: var(--gold); }
.sidebar nav a { display: flex; justify-content: space-between; align-items: center; color: #d6deee; padding: 8px 10px; border-radius: 8px; font-size: 14px; }
.sidebar nav a:hover, .sidebar nav a.active { background: rgba(224,184,74,.14); color: #fff; }
.sidebar .phase { font-size: 10px; opacity: .6; }
main { padding: 28px 32px; max-width: 1200px; width: 100%; }
h1 { font-size: 24px; margin: 0 0 4px; }
.sub { color: var(--muted); margin: 0 0 22px; }
.grid { display: grid; gap: 16px; grid-template-columns: repeat(auto-fit, minmax(190px, 1fr)); }
.card { background: var(--surface); border: 1px solid var(--line); border-radius: 14px; padding: 18px; box-shadow: var(--shadow); }
.card h2 { font-size: 13px; text-transform: uppercase; letter-spacing: .08em; color: var(--muted); margin: 0 0 10px; font-weight: 600; }
.stat { font-size: 28px; font-weight: 700; }
.pill { display: inline-block; padding: 2px 10px; border-radius: 999px; font-size: 12px; font-weight: 600; border: 1px solid var(--line); }
.ok { color: var(--ok); } .warn { color: var(--warn); } .bad { color: var(--bad); }
table { width: 100%; border-collapse: collapse; background: var(--surface); border-radius: 12px; overflow: hidden; box-shadow: var(--shadow); }
th, td { text-align: left; padding: 10px 12px; border-bottom: 1px solid var(--line); font-size: 13px; vertical-align: top; }
th { color: var(--muted); font-weight: 600; background: rgba(127,127,127,.06); }
.mono { font-family: ui-monospace, Menlo, Consolas, monospace; font-size: 12px; word-break: break-all; }
form.panel { display: grid; gap: 14px; max-width: 520px; }
label { display: grid; gap: 6px; font-weight: 600; font-size: 14px; }
label.check { display: flex; align-items: center; gap: 10px; font-weight: 500; }
input[type=email], input[type=password], input[type=number], input[type=text] {
  padding: 10px 12px; border-radius: 10px; border: 1px solid var(--line); background: var(--surface); color: var(--ink); font: inherit;
}
button, .btn { background: var(--gold); color: #0b1d3a; border: 0; padding: 10px 16px; border-radius: 10px; font-weight: 700; cursor: pointer; font: inherit; }
button.danger { background: var(--bad); color: #fff; }
.notice { border-left: 4px solid var(--warn); background: var(--surface); padding: 12px 14px; border-radius: 10px; margin-bottom: 18px; box-shadow: var(--shadow); }
.notice.error { border-color: var(--bad); }
.login-wrap { min-height: 100vh; display: grid; place-items: center; padding: 20px; }
.login-card { width: 100%; max-width: 380px; }
.login-card .brand { padding: 0 0 14px; color: var(--ink); font-size: 20px; }
.login-card .brand span { color: var(--gold); }
.row { display: flex; justify-content: space-between; align-items: center; gap: 12px; flex-wrap: wrap; }
.kv { display: grid; grid-template-columns: 180px 1fr; gap: 6px 12px; font-size: 14px; }
.kv dt { color: var(--muted); } .kv dd { margin: 0; }
@media (max-width: 800px) { .shell { grid-template-columns: 1fr; } main { padding: 20px; } }
`;

export function layout(opts: { title: string; body: string; active?: string; email?: string; csrfSafe?: boolean }): string {
  const nav = NAV_ITEMS.map(
    (item) =>
      `<a href="${item.href}" class="${opts.active === item.href ? 'active' : ''}"><span>${esc(item.label)}</span>` +
      (item.phase > 1 ? `<span class="phase">P${item.phase}</span>` : '') +
      `</a>`,
  ).join('');
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex,nofollow">
<title>${esc(opts.title)} · MadridPulse AI</title>
<style>${STYLES}</style>
</head>
<body>
<div class="shell">
  <aside class="sidebar">
    <div class="brand">MADRID<span>PULSE</span> AI</div>
    <nav>${nav}</nav>
    <form method="post" action="/logout" style="margin-top:24px;padding:0 10px">
      <button type="submit" style="width:100%;background:transparent;color:#d6deee;border:1px solid rgba(255,255,255,.2)">Sign out</button>
    </form>
    <p class="phase" style="padding:14px 10px 0;opacity:.55;font-size:11px">Unofficial. Not affiliated with or operated by Real Madrid.</p>
  </aside>
  <main>${opts.body}</main>
</div>
</body>
</html>`;
}

export function loginPage(error?: string): string {
  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex,nofollow"><title>Sign in · MadridPulse AI</title><style>${STYLES}</style></head>
<body><div class="login-wrap"><div class="card login-card">
  <div class="brand">MADRID<span>PULSE</span> AI</div>
  <p class="sub">Administration sign-in</p>
  ${error ? `<div class="notice error">${esc(error)}</div>` : ''}
  <form method="post" action="/login" class="panel">
    <label>Email <input type="email" name="email" required autocomplete="username"></label>
    <label>Password <input type="password" name="password" required autocomplete="current-password"></label>
    <button type="submit">Sign in</button>
  </form>
  <p class="sub" style="margin:16px 0 0;font-size:12px">Unofficial fan-run tool. Not affiliated with or operated by Real Madrid CF.</p>
</div></div></body></html>`;
}

export function placeholderPage(title: string, phase: number, active: string, email: string): string {
  return layout({
    title,
    active,
    email,
    body: `<h1>${esc(title)}</h1>
<p class="sub">This section is part of Phase ${phase}. The navigation and data model are in place; the feature is not built yet.</p>
<div class="card"><h2>Status</h2><p>Scheduled for Phase ${phase}. See the project README for the phase plan.</p></div>`,
  });
}

export interface OverviewData {
  monitoringEnabled: boolean;
  publishingEnabled: boolean;
  killSwitch: boolean;
  lastCheckAt: number | null;
  lastCheckStatus: string | null;
  nextCheckAt: number | null;
  newsToday: number;
  importantNews: number;
  graphicsGenerated: number;
  tweetsPublished: number;
  failedJobs: number;
  pendingJobs: number;
  connections: { provider: string; status: string; lastError: string | null }[];
}

function fmtTime(ms: number | null): string {
  if (ms === null) return '—';
  return new Date(ms).toLocaleString('en-GB', { timeZone: 'Africa/Lagos', dateStyle: 'medium', timeStyle: 'short' }) + ' WAT';
}

function statusClass(status: string): string {
  if (status === 'CONNECTED' || status === 'OK' || status === 'SUCCESS') return 'ok';
  if (status === 'NOT_CONNECTED' || status === 'MOCK' || status === 'RATE_LIMITED') return 'warn';
  return 'bad';
}

export function overviewPage(d: OverviewData, email: string): string {
  const card = (label: string, value: string | number, extra = '') =>
    `<div class="card"><h2>${esc(label)}</h2><div class="stat">${esc(value)}</div>${extra}</div>`;
  const conn = d.connections
    .map((c) => `<tr><td>${esc(c.provider)}</td><td><span class="pill ${statusClass(c.status)}">${esc(c.status)}</span></td><td>${esc(c.lastError ?? '—')}</td></tr>`)
    .join('');
  return layout({
    title: 'Overview',
    active: '/overview',
    email,
    body: `
<h1>Overview</h1>
<p class="sub">Monitoring, publishing and processing health at a glance.</p>
${d.killSwitch ? '<div class="notice error"><strong>Emergency kill switch is ON.</strong> All automatic X publishing is halted.</div>' : ''}
${!d.publishingEnabled && !d.killSwitch ? '<div class="notice">Automatic publishing is <strong>disabled</strong>. Monitoring and classification can run; nothing will be posted to X.</div>' : ''}
<div class="grid">
  ${card('Monitoring', d.monitoringEnabled ? 'Enabled' : 'Paused', `<p class="sub" style="margin:6px 0 0">Every 5 minutes</p>`)}
  ${card('Last successful check', fmtTime(d.lastCheckAt), `<p class="sub" style="margin:6px 0 0">${d.lastCheckStatus ? esc(d.lastCheckStatus) : 'No checks yet'}</p>`)}
  ${card('Next scheduled check', fmtTime(d.nextCheckAt))}
  ${card('News detected (24h)', d.newsToday)}
  ${card('Important news', d.importantNews)}
  ${card('Graphics generated', d.graphicsGenerated)}
  ${card('Posts published', d.tweetsPublished)}
  ${card('Failed / dead jobs', d.failedJobs)}
  ${card('Pending queue jobs', d.pendingJobs)}
</div>
<h2 style="margin:28px 0 10px;font-size:18px">Connections</h2>
<table><thead><tr><th>Provider</th><th>Status</th><th>Last error</th></tr></thead>
<tbody>${conn || '<tr><td colspan="3">No connections recorded.</td></tr>'}</tbody></table>`,
  });
}

export function settingsPage(
  s: {
    monitoringEnabled: boolean;
    publishingEnabled: boolean;
    killSwitch: boolean;
    dailyPublishLimit: number;
    aiConfidenceThreshold: number;
    maxRetryAttempts: number;
  },
  email: string,
  message?: string,
): string {
  return layout({
    title: 'Automation Settings',
    active: '/settings',
    email,
    body: `
<h1>Automation Settings</h1>
<p class="sub">Changes take effect on the next monitoring run. Every change is written to the activity log.</p>
${message ? `<div class="notice">${esc(message)}</div>` : ''}
<form method="post" action="/settings" class="panel card">
  <label class="check"><input type="checkbox" name="monitoring_enabled" value="1" ${s.monitoringEnabled ? 'checked' : ''}> Monitoring enabled</label>
  <label class="check"><input type="checkbox" name="publishing_enabled" value="1" ${s.publishingEnabled ? 'checked' : ''}> Automatic X publishing enabled</label>
  <label class="check"><input type="checkbox" name="kill_switch" value="1" ${s.killSwitch ? 'checked' : ''}> <strong>Emergency kill switch</strong> (halts all publishing immediately; overrides the setting above)</label>
  <label>Daily publishing limit (0–50)
    <input type="number" name="daily_publish_limit" min="0" max="50" value="${s.dailyPublishLimit}" required></label>
  <label>AI confidence threshold (0–1)
    <input type="number" name="ai_confidence_threshold" min="0" max="1" step="0.01" value="${s.aiConfidenceThreshold}" required></label>
  <label>Max retry attempts (0–20)
    <input type="number" name="max_retry_attempts" min="0" max="20" value="${s.maxRetryAttempts}" required></label>
  <div><button type="submit">Save settings</button></div>
</form>`,
  });
}

export function logsPage(
  rows: { createdAt: number; level: string; event: string; message: string; entityId: string | null }[],
  email: string,
): string {
  const body = rows
    .map(
      (r) =>
        `<tr><td class="mono">${esc(fmtTime(r.createdAt))}</td><td><span class="pill ${r.level === 'ERROR' ? 'bad' : r.level === 'WARN' ? 'warn' : 'ok'}">${esc(r.level)}</span></td><td class="mono">${esc(r.event)}</td><td>${esc(r.message)}</td></tr>`,
    )
    .join('');
  return layout({
    title: 'Activity Logs',
    active: '/logs',
    email,
    body: `<h1>Activity Logs</h1><p class="sub">Most recent 200 entries.</p>
<table><thead><tr><th>Time</th><th>Level</th><th>Event</th><th>Message</th></tr></thead>
<tbody>${body || '<tr><td colspan="4">No log entries yet.</td></tr>'}</tbody></table>`,
  });
}

export function accountPage(email: string, role: string, lastLoginAt: number | null): string {
  return layout({
    title: 'Account Settings',
    active: '/account',
    email,
    body: `<h1>Account Settings</h1><p class="sub">Signed-in administrator details.</p>
<div class="card kv"><dt>Email</dt><dd>${esc(email)}</dd><dt>Role</dt><dd>${esc(role)}</dd><dt>Last sign-in</dt><dd>${esc(fmtTime(lastLoginAt))}</dd></div>
<p class="sub" style="margin-top:14px">Password changes are made with <code>npm run admin:hash</code> (see README).</p>`,
  });
}

export function healthPage(checks: { name: string; ok: boolean; detail: string }[], email: string): string {
  const rows = checks
    .map((c) => `<tr><td>${esc(c.name)}</td><td><span class="pill ${c.ok ? 'ok' : 'bad'}">${c.ok ? 'OK' : 'FAIL'}</span></td><td>${esc(c.detail)}</td></tr>`)
    .join('');
  return layout({
    title: 'System Health',
    active: '/health',
    email,
    body: `<h1>System Health</h1><p class="sub">Live checks run on each request.</p>
<table><thead><tr><th>Check</th><th>Status</th><th>Detail</th></tr></thead><tbody>${rows}</tbody></table>`,
  });
}

export interface NewsRow {
  id: string;
  xPostId: string;
  text: string;
  sourceUrl: string;
  postedAt: number;
  mediaJson: string | null;
  status: string;
  category: string | null;
  importanceScore: number | null;
  aiSummary: string | null;
  errorMessage: string | null;
}

export function newsPage(rows: NewsRow[], email: string, monitor: { lastStatus: string | null; cursor: string | null }): string {
  const body = rows
    .map((r) => {
      const media = r.mediaJson ? (JSON.parse(r.mediaJson) as unknown[]).length : 0;
      return `<tr>
<td class="mono">${esc(fmtTime(r.postedAt))}</td>
<td>${esc(r.text)}${r.aiSummary ? `<div class="sub" style="margin:4px 0 0">${esc(r.aiSummary)}</div>` : ''}${media ? `<div class="sub" style="margin:4px 0 0">${media} media attached</div>` : ''}</td>
<td><a href="${esc(r.sourceUrl)}" rel="noopener noreferrer" target="_blank">Original post</a></td>
<td><span class="pill">${esc(r.status)}</span><form method="post" action="/news/${esc(r.id)}/graphic" style="margin-top:6px"><button type="submit">Create graphic</button></form></td>
<td>${esc(r.category ?? 'Pending classification')}</td>
<td>${r.importanceScore === null ? '—' : esc(r.importanceScore.toFixed(2))}</td>
<td>${esc(r.errorMessage ?? '—')}</td>
</tr>`;
    })
    .join('');
  return layout({
    title: 'Live News Feed',
    active: '/news',
    email,
    body: `<h1>Live News Feed</h1>
<p class="sub">Posts from the monitored official account, newest first. Classification and importance scoring arrive in Phase 3.</p>
<div class="card kv" style="margin-bottom:18px">
  <dt>Last monitor run</dt><dd>${esc(monitor.lastStatus ?? 'No runs yet')}</dd>
  <dt>Cursor (last processed post ID)</dt><dd class="mono">${esc(monitor.cursor ?? '—')}</dd>
</div>
<table><thead><tr><th>Posted</th><th>Post</th><th>Source</th><th>Status</th><th>Category</th><th>Importance</th><th>Notes</th></tr></thead>
<tbody>${body || '<tr><td colspan="7">No posts stored yet. The monitor runs every five minutes.</td></tr>'}</tbody></table>`,
  });
}

export interface ConnectionRow {
  provider: string;
  status: string;
  accountId: string | null;
  displayName: string | null;
  monitoredAccountId: string | null;
  monitoredDisplayName: string | null;
  lastCheckedAt: number | null;
  lastError: string | null;
  rateLimitedUntil: number | null;
}

export function connectionsPage(
  rows: ConnectionRow[],
  opts: { email: string; mode: string; monitoredIdConfigured: boolean; message?: string },
): string {
  const table = rows
    .map(
      (c) => `<tr>
<td>${esc(c.provider)}</td>
<td><span class="pill ${statusClass(c.status)}">${esc(c.status)}</span></td>
<td class="mono">${esc(c.accountId ?? '—')}<div>${esc(c.displayName ?? '')}</div></td>
<td class="mono">${esc(c.monitoredAccountId ?? '—')}<div>${esc(c.monitoredDisplayName ?? '')}</div></td>
<td>${esc(fmtTime(c.lastCheckedAt))}</td>
<td>${esc(c.lastError ?? '—')}${c.rateLimitedUntil ? `<div class="warn">Paused until ${esc(fmtTime(c.rateLimitedUntil))}</div>` : ''}</td>
</tr>`,
    )
    .join('');
  return layout({
    title: 'API Connections',
    active: '/connections',
    email: opts.email,
    body: `<h1>API Connections</h1>
<p class="sub">X mode: <strong>${esc(opts.mode)}</strong>${opts.mode === 'mock' ? ' (fixtures only, no calls to X)' : ''}. Credentials are secrets and are never shown here.</p>
${opts.message ? `<div class="notice">${esc(opts.message)}</div>` : ''}
${!opts.monitoredIdConfigured ? '<div class="notice error">REAL_MADRID_ACCOUNT_ID is not set. Monitoring cannot run until it is configured.</div>' : ''}
<table><thead><tr><th>Provider</th><th>Status</th><th>Owner account</th><th>Monitored account</th><th>Last checked</th><th>Last error</th></tr></thead>
<tbody>${table || '<tr><td colspan="6">No connections recorded.</td></tr>'}</tbody></table>
<form method="post" action="/connections/x/verify" class="panel card" style="margin-top:20px">
  <p style="margin:0">Verify the owner account (OAuth 1.0a) and the monitored official account (by ID). Makes one read call per account.</p>
  <div><button type="submit">Verify X connection</button></div>
</form>`,
  });
}

export interface PlayerRow {
  id: string;
  fullName: string;
  position: string | null;
  shirtNumber: number | null;
  isActive: number;
  source: string;
  photoR2Key: string | null;
  photoRightsAttested: number;
  updatedAt: number;
}

const POSITIONS = ['', 'GK', 'DF', 'MF', 'FW'];

export function playersPage(rows: PlayerRow[], email: string, message?: string): string {
  const posOptions = (selected: string | null) =>
    POSITIONS.map((p) => `<option value="${p}" ${(selected ?? '') === p ? 'selected' : ''}>${p || '—'}</option>`).join('');
  const body = rows
    .map(
      (r) => `<tr>
<td colspan="7" style="padding:0">
<form method="post" action="/players/${esc(r.id)}" class="row" style="padding:10px 12px;flex-wrap:wrap;gap:8px;align-items:center">
  <input type="text" name="fullName" value="${esc(r.fullName)}" required minlength="2" maxlength="80" style="min-width:200px">
  <select name="position">${posOptions(r.position)}</select>
  <input type="number" name="shirtNumber" min="1" max="99" value="${r.shirtNumber ?? ''}" style="width:90px" placeholder="No.">
  <input type="text" name="source" value="${esc(r.source)}" required maxlength="120" style="min-width:160px" placeholder="Source">
  <button type="submit">Save</button>
</form>
<div class="row" style="padding:0 12px 12px;flex-wrap:wrap;gap:12px">
  <span class="pill ${r.isActive ? 'ok' : 'warn'}">${r.isActive ? 'Active' : 'Inactive'}</span>
  <span class="sub" style="margin:0">${r.photoR2Key && r.photoRightsAttested ? `Photo: <a href="/media/players/${esc(r.id)}" target="_blank" rel="noopener">view</a>` : 'No authorised photo (typographic card will be used)'}</span>
  <form method="post" action="/players/${esc(r.id)}/active" style="display:inline">
    <input type="hidden" name="active" value="${r.isActive ? '0' : '1'}">
    <button type="submit" class="${r.isActive ? 'danger' : ''}">${r.isActive ? 'Deactivate' : 'Reactivate'}</button>
  </form>
  <form method="post" action="/players/${esc(r.id)}/photo" enctype="multipart/form-data" class="row" style="gap:8px;flex-wrap:wrap">
    <input type="file" name="photo" accept="image/jpeg,image/png,image/webp" required>
    <label class="check" style="font-size:12px"><input type="checkbox" name="rights" value="1" required> I hold the rights to use this photo</label>
    <button type="submit">Upload photo</button>
  </form>
</div>
</td></tr>`,
    )
    .join('');
  return layout({
    title: 'Player Database',
    active: '/players',
    email,
    body: `<h1>Player Database</h1>
<p class="sub">Squad data used by graphics. Only players you deactivate are excluded. Photos are used only when you confirm you hold their rights; photos are never generated.</p>
${message ? `<div class="notice">${esc(message)}</div>` : ''}
<form method="post" action="/players" class="card panel" style="margin-bottom:20px">
  <h2 style="margin:0">Add player</h2>
  <label>Full name <input type="text" name="fullName" required minlength="2" maxlength="80"></label>
  <label>Position <select name="position">${posOptions(null)}</select></label>
  <label>Shirt number (1–99) <input type="number" name="shirtNumber" min="1" max="99"></label>
  <label>Source of information <input type="text" name="source" required maxlength="120" value="manual"></label>
  <div><button type="submit">Add player</button></div>
</form>
<table><tbody>${body || '<tr><td>No players yet.</td></tr>'}</tbody></table>`,
  });
}

export interface GraphicRow {
  id: string;
  category: string;
  template: string | null;
  status: string;
  imageR2Key: string | null;
  errorMessage: string | null;
  headline: string | null;
  renderedAt: number | null;
}

export function graphicsPage(rows: GraphicRow[], email: string, message?: string): string {
  const body = rows
    .map(
      (r) => `<tr>
<td>${esc(r.headline ?? '—')}<div class="sub" style="margin:2px 0 0">${esc(r.category)}</div></td>
<td>${esc(r.template ?? '—')}</td>
<td><span class="pill">${esc(r.status)}</span></td>
<td>${r.imageR2Key ? `<a href="/media/graphics/${esc(r.id)}" target="_blank" rel="noopener">View PNG</a>` : '—'}</td>
<td>${esc(r.renderedAt ? fmtTime(r.renderedAt) : '—')}</td>
<td class="warn">${esc(r.errorMessage ?? '')}</td>
<td><form method="post" action="/graphics/${esc(r.id)}/render"><button type="submit">${r.imageR2Key ? 'Regenerate' : 'Render'}</button></form></td>
</tr>`,
    )
    .join('');
  return layout({
    title: 'Graphics Library',
    active: '/graphics',
    email,
    body: `<h1>Graphics Library</h1>
<p class="sub">Generated graphics are stored in a private bucket. Images appear here for review only; they are not public until published.</p>
${message ? `<div class="notice">${esc(message)}</div>` : ''}
<table><thead><tr><th>Story</th><th>Template</th><th>Status</th><th>Image</th><th>Rendered</th><th>Error</th><th></th></tr></thead>
<tbody>${body || '<tr><td colspan="7">No graphics yet. Use "Create graphic" on a news item.</td></tr>'}</tbody></table>`,
  });
}
