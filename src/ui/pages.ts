// Page templates. Each function returns a complete HTML document.
// Exported names, parameters and form field names are a contract with src/index.ts; do not rename them.
import {
  alert,
  barChart,
  card,
  cardHead,
  emptyState,
  esc,
  fmtTime,
  pageHead,
  pill,
  stack,
  stat,
  statusTone,
  table,
  type Tone,
} from './components';
import { icon } from './icons';
import { htmlDocument, layout, NAV_ITEMS } from './shell';

export { esc, layout, NAV_ITEMS };

const POSITIONS = ['', 'GK', 'DF', 'MF', 'FW'];

// Messages come back from redirects as plain text. Anything that reads as a refusal is shown as an error.
function messageAlert(message: string): string {
  return alert(/^(rejected|failed|error|not )/i.test(message) ? 'bad' : 'info', message);
}

export function loginPage(error?: string): string {
  return htmlDocument({
    title: 'Sign in',
    body: `<div class="auth"><div class="card auth-card">
  <div class="brand"><span class="brand-mark">MP</span><span>MadridPulse AI<small>Administration</small></span></div>
  <h1>Sign in</h1>
  <p class="lead">Use your administrator account to continue.</p>
  ${error ? alert('bad', error) : ''}
  <form method="post" action="/login" class="stack">
    <label class="field"><span>Email</span><input type="email" name="email" required autocomplete="username"></label>
    <label class="field"><span>Password</span><input type="password" name="password" required autocomplete="current-password"></label>
    <button class="btn btn-block" type="submit">Sign in</button>
  </form>
  <p class="auth-foot">Unofficial fan-run tool. Not affiliated with or operated by Real Madrid CF.</p>
</div></div>`,
  });
}

export function placeholderPage(title: string, phase: number, active: string, email: string): string {
  return layout({
    title,
    active,
    email,
    body: stack(
      pageHead(title, `Planned for Phase ${phase}.`),
      card(emptyState('clock', `Coming in Phase ${phase}`, 'The navigation and data model for this section are in place. The feature itself is built in a later phase.')),
    ),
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
  // Optional: posts detected per day for the last seven days, oldest first.
  newsByDay?: { label: string; count: number }[];
}

export function overviewPage(d: OverviewData, email: string): string {
  const banner = d.killSwitch
    ? alert('bad', 'Emergency kill switch is on', 'All automatic X publishing is halted.')
    : d.publishingEnabled
      ? ''
      : alert('warn', 'Automatic publishing is disabled', 'Monitoring and classification can run. Nothing will be posted to X.');

  const stats = [
    stat({ label: 'Monitoring', value: d.monitoringEnabled ? 'Enabled' : 'Paused', icon: 'activity', hint: 'Runs every 5 minutes' }),
    stat({ label: 'Last successful check', value: fmtTime(d.lastCheckAt), icon: 'clock', hint: d.lastCheckStatus ?? 'No checks yet' }),
    stat({ label: 'Next scheduled check', value: fmtTime(d.nextCheckAt), icon: 'clock' }),
    stat({ label: 'News detected (24h)', value: d.newsToday, icon: 'news' }),
    stat({ label: 'Important news', value: d.importantNews, icon: 'sparkles' }),
    stat({ label: 'Graphics generated', value: d.graphicsGenerated, icon: 'image' }),
    stat({ label: 'Posts published', value: d.tweetsPublished, icon: 'send' }),
    stat({
      label: 'Failed / dead jobs',
      value: d.failedJobs,
      icon: 'alert',
      tone: d.failedJobs > 0 ? 'bad' : 'ok',
      hint: d.failedJobs > 0 ? 'Needs attention' : 'None',
    }),
    stat({ label: 'Pending queue jobs', value: d.pendingJobs, icon: 'inbox' }),
  ].join('');

  const points = d.newsByDay ?? [];
  const chart = points.some((p) => p.count > 0)
    ? barChart(points.map((p) => ({ label: p.label, value: p.count })))
    : emptyState('news', 'No news in the last 7 days', 'Detected posts appear here once the monitor has run.');

  const connRows = d.connections
    .map((c) => `<tr><td><strong>${esc(c.provider)}</strong></td><td>${pill(c.status, statusTone(c.status))}</td><td>${esc(c.lastError ?? '—')}</td></tr>`)
    .join('');

  return layout({
    title: 'Overview',
    active: '/overview',
    email,
    body: stack(
      pageHead('Overview', 'Monitoring, classification and publishing health at a glance.'),
      banner,
      `<div class="grid grid-4">${stats}</div>`,
      card(cardHead('News detected, last 7 days', '<span class="hint">Africa/Lagos</span>') + `<div class="card-pad">${chart}</div>`),
      `<div><h2 class="section-title">Connections</h2>${table(
        ['Provider', 'Status', 'Last error'],
        connRows || `<tr><td colspan="3">${emptyState('plug', 'No connections recorded', 'Verify the X connection on the API Connections page.')}</td></tr>`,
      )}</div>`,
    ),
  });
}

function toggle(name: string, title: string, text: string, checked: boolean, danger = false): string {
  return (
    `<label class="toggle${danger ? ' danger' : ''}">` +
    `<span class="switch"><input type="checkbox" name="${name}" value="1"${checked ? ' checked' : ''}><span></span></span>` +
    `<span class="toggle-text"><strong>${esc(title)}</strong><span class="hint">${esc(text)}</span></span>` +
    `</label>`
  );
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
    body: stack(
      pageHead('Automation Settings', 'Changes take effect on the next monitoring run. Every change is written to the activity log.'),
      message ? messageAlert(message) : '',
      `<form method="post" action="/settings" class="stack">` +
        card(
          cardHead('Automation') +
            `<div class="card-pad stack">` +
            toggle('monitoring_enabled', 'Monitoring enabled', 'Check the official account every five minutes.', s.monitoringEnabled) +
            toggle('publishing_enabled', 'Automatic X publishing enabled', 'Post approved content to X without manual review.', s.publishingEnabled) +
            toggle('kill_switch', 'Emergency kill switch', 'Halts all publishing immediately. Overrides the setting above.', s.killSwitch, true) +
            `</div>`,
        ) +
        card(
          cardHead('Limits and thresholds') +
            `<div class="card-pad form-grid">` +
            `<label class="field"><span>Daily publishing limit</span>` +
            `<input type="number" name="daily_publish_limit" min="0" max="50" value="${s.dailyPublishLimit}" required>` +
            `<span class="hint">Between 0 and 50 posts per day.</span></label>` +
            `<label class="field"><span>AI confidence threshold</span>` +
            `<input type="number" name="ai_confidence_threshold" min="0" max="1" step="0.01" value="${s.aiConfidenceThreshold}" required>` +
            `<span class="hint">Between 0 and 1.</span></label>` +
            `<label class="field"><span>Max retry attempts</span>` +
            `<input type="number" name="max_retry_attempts" min="0" max="20" value="${s.maxRetryAttempts}" required>` +
            `<span class="hint">Between 0 and 20 retries for a failed job.</span></label>` +
            `</div>`,
        ) +
        `<div class="form-actions"><button class="btn" type="submit">Save settings</button></div>` +
        `</form>`,
    ),
  });
}

export function logsPage(
  rows: { createdAt: number; level: string; event: string; message: string; entityId: string | null }[],
  email: string,
): string {
  const levelTone = (level: string): Tone => (level === 'ERROR' ? 'bad' : level === 'WARN' ? 'warn' : 'ok');
  const body = rows
    .map(
      (r) =>
        `<tr><td class="mono">${esc(fmtTime(r.createdAt))}</td><td>${pill(r.level, levelTone(r.level))}</td><td class="mono">${esc(r.event)}</td><td>${esc(r.message)}</td></tr>`,
    )
    .join('');
  return layout({
    title: 'Activity Logs',
    active: '/logs',
    email,
    body: stack(
      pageHead('Activity Logs', 'The most recent 200 entries.'),
      table(
        ['Time', 'Level', 'Event', 'Message'],
        body || `<tr><td colspan="4">${emptyState('logs', 'No activity yet', 'Events appear here as monitoring runs, settings change and sign-ins happen.')}</td></tr>`,
        true,
      ),
    ),
  });
}

export function accountPage(email: string, role: string, lastLoginAt: number | null): string {
  return layout({
    title: 'Account Settings',
    active: '/account',
    email,
    body: stack(
      pageHead('Account Settings', 'Signed-in administrator details.'),
      card(
        cardHead('Profile') +
          `<dl class="kv"><dt>Email</dt><dd>${esc(email)}</dd><dt>Role</dt><dd>${pill(role)}</dd><dt>Last sign-in</dt><dd>${esc(fmtTime(lastLoginAt))}</dd></dl>`,
      ),
      `<p class="hint">Password changes are made with <code>npm run admin:hash</code>. See the README.</p>`,
    ),
  });
}

export function healthPage(checks: { name: string; ok: boolean; detail: string }[], email: string): string {
  const rows = checks
    .map((c) => `<tr><td><strong>${esc(c.name)}</strong></td><td>${pill(c.ok ? 'OK' : 'FAIL', c.ok ? 'ok' : 'bad')}</td><td>${esc(c.detail)}</td></tr>`)
    .join('');
  return layout({
    title: 'System Health',
    active: '/health',
    email,
    body: stack(
      pageHead('System Health', 'Live checks run on each request.'),
      table(['Check', 'Status', 'Detail'], rows || `<tr><td colspan="3">${emptyState('shield', 'No checks configured', 'Health checks will appear here.')}</td></tr>`),
    ),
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
<td><div class="post-text">${esc(r.text)}</div>${r.aiSummary ? `<span class="sub">${esc(r.aiSummary)}</span>` : ''}${media ? `<span class="sub">${media} media attached</span>` : ''}<a class="sub-link" href="${esc(r.sourceUrl)}" rel="noopener noreferrer" target="_blank">View original post</a></td>
<td>${esc(r.category ?? 'Pending classification')}<span class="sub">Importance ${r.importanceScore === null ? '—' : esc(r.importanceScore.toFixed(2))}</span></td>
<td>${pill(r.status, statusTone(r.status === 'FAILED' ? 'FAILED' : 'OK'))}${r.errorMessage ? `<span class="sub tone-bad">${esc(r.errorMessage)}</span>` : ''}</td>
<td><form method="post" action="/news/${esc(r.id)}/graphic"><button class="btn btn-sm btn-ghost" type="submit">${icon('image', 14)} Create graphic</button></form></td>
</tr>`;
    })
    .join('');

  return layout({
    title: 'Live News Feed',
    active: '/news',
    email,
    body: stack(
      pageHead('Live News Feed', 'Posts from the monitored official account, newest first.'),
      card(
        cardHead('Monitor status') +
          `<dl class="kv"><dt>Last monitor run</dt><dd>${esc(monitor.lastStatus ?? 'No runs yet')}</dd><dt>Cursor</dt><dd class="mono">${esc(monitor.cursor ?? '—')}</dd></dl>`,
      ),
      table(
        ['Posted', 'Post', 'Category', 'Status', 'Action'],
        body || `<tr><td colspan="5">${emptyState('inbox', 'No posts stored yet', 'The monitor runs every five minutes and stores new posts here.')}</td></tr>`,
      ),
    ),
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
  const body = rows
    .map(
      (c) => `<tr>
<td><strong>${esc(c.provider)}</strong></td>
<td>${pill(c.status, statusTone(c.status))}</td>
<td class="mono">${esc(c.accountId ?? '—')}${c.displayName ? `<span class="sub">${esc(c.displayName)}</span>` : ''}</td>
<td class="mono">${esc(c.monitoredAccountId ?? '—')}${c.monitoredDisplayName ? `<span class="sub">${esc(c.monitoredDisplayName)}</span>` : ''}</td>
<td>${esc(fmtTime(c.lastCheckedAt))}</td>
<td>${esc(c.lastError ?? '—')}${c.rateLimitedUntil ? `<span class="sub tone-warn">Paused until ${esc(fmtTime(c.rateLimitedUntil))}</span>` : ''}</td>
</tr>`,
    )
    .join('');

  return layout({
    title: 'API Connections',
    active: '/connections',
    email: opts.email,
    body: stack(
      pageHead('API Connections', 'Credentials are secrets and are never shown here.'),
      alert('info', `X mode: ${opts.mode}`, opts.mode === 'mock' ? 'Fixtures only. No calls are made to X.' : undefined),
      opts.message ? messageAlert(opts.message) : '',
      !opts.monitoredIdConfigured
        ? alert('bad', 'REAL_MADRID_ACCOUNT_ID is not set', 'Monitoring cannot run until it is configured.')
        : '',
      table(
        ['Provider', 'Status', 'Owner account', 'Monitored account', 'Last checked', 'Last error'],
        body || `<tr><td colspan="6">${emptyState('plug', 'No connections recorded', 'Run a verification below to record the X connection.')}</td></tr>`,
      ),
      card(
        cardHead('Verify X connection') +
          `<div class="card-pad stack"><p class="hint" style="margin:0">Checks the owner account (OAuth 1.0a) and the monitored official account by ID. Makes one read call per account.</p>` +
          `<form method="post" action="/connections/x/verify"><button class="btn" type="submit">Verify X connection</button></form></div>`,
      ),
    ),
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

export function playersPage(rows: PlayerRow[], email: string, message?: string): string {
  const posOptions = (selected: string | null) =>
    POSITIONS.map((p) => `<option value="${p}"${(selected ?? '') === p ? ' selected' : ''}>${p || '—'}</option>`).join('');

  const body = rows
    .map((r) => {
      // Each row edits through a form attribute, so the inputs can sit in table cells.
      const formId = `pl-${esc(r.id)}`;
      const hasPhoto = Boolean(r.photoR2Key && r.photoRightsAttested);
      return `<tr>
<td><form id="${formId}" method="post" action="/players/${esc(r.id)}" class="hidden-form"></form>
  <input form="${formId}" type="text" name="fullName" value="${esc(r.fullName)}" required minlength="2" maxlength="80" aria-label="Full name"></td>
<td><select form="${formId}" name="position" aria-label="Position">${posOptions(r.position)}</select></td>
<td><input form="${formId}" class="num-input" type="number" name="shirtNumber" min="1" max="99" value="${r.shirtNumber ?? ''}" aria-label="Shirt number"></td>
<td><input form="${formId}" type="text" name="source" value="${esc(r.source)}" required maxlength="120" aria-label="Source"></td>
<td>${pill(r.isActive ? 'Active' : 'Inactive', r.isActive ? 'ok' : 'warn')}</td>
<td>${hasPhoto ? `<a href="/media/players/${esc(r.id)}" target="_blank" rel="noopener">View photo</a>` : '<span class="muted">Typographic card</span>'}
  <details class="edit"><summary>${icon('image', 14)} Upload photo</summary>
    <form method="post" action="/players/${esc(r.id)}/photo" enctype="multipart/form-data">
      <input type="file" name="photo" accept="image/jpeg,image/png,image/webp" required>
      <label class="check"><input type="checkbox" name="rights" value="1" required> I hold the rights to use this photo</label>
      <button class="btn btn-sm" type="submit">Upload</button>
    </form>
  </details></td>
<td><div class="row-actions">
  <button form="${formId}" class="btn btn-sm" type="submit">Save</button>
  <form method="post" action="/players/${esc(r.id)}/active">
    <input type="hidden" name="active" value="${r.isActive ? '0' : '1'}">
    <button class="btn btn-sm ${r.isActive ? 'btn-danger' : 'btn-ghost'}" type="submit">${r.isActive ? 'Deactivate' : 'Reactivate'}</button>
  </form></div></td>
</tr>`;
    })
    .join('');

  return layout({
    title: 'Player Database',
    active: '/players',
    email,
    body: stack(
      pageHead('Player Database', 'Squad data used by graphics. Photos are used only when you confirm you hold the rights. Photos are never generated.'),
      message ? messageAlert(message) : '',
      card(
        cardHead('Add player') +
          `<form method="post" action="/players" class="card-pad form-grid">
  <label class="field"><span>Full name</span><input type="text" name="fullName" required minlength="2" maxlength="80"></label>
  <label class="field"><span>Position</span><select name="position">${posOptions(null)}</select></label>
  <label class="field"><span>Shirt number</span><input type="number" name="shirtNumber" min="1" max="99"><span class="hint">1 to 99, optional</span></label>
  <label class="field"><span>Source of information</span><input type="text" name="source" required maxlength="120" value="manual"></label>
  <div class="form-actions" style="grid-column:1/-1"><button class="btn" type="submit">Add player</button></div>
</form>`,
      ),
      table(
        ['Player', 'Position', 'No.', 'Source', 'Status', 'Photo', 'Actions'],
        body || `<tr><td colspan="7">${emptyState('users', 'No players yet', 'Add a player above. Graphics use this list.')}</td></tr>`,
        true,
      ),
    ),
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
  const statusTone = (s: string): Tone => (s === 'RENDERED' ? 'ok' : s === 'FAILED' ? 'bad' : 'neutral');
  const cards = rows
    .map((r) => {
      const thumb = r.imageR2Key
        ? `<img src="/media/graphics/${esc(r.id)}" alt="${esc('Graphic: ' + (r.headline ?? 'untitled'))}" loading="lazy">`
        : `<div class="none">${icon('image', 26)}<span>Not rendered yet</span></div>`;
      return `<article class="card graphic">
  <div class="thumb">${thumb}</div>
  <div class="card-body">
    <div class="row">${pill(r.status, statusTone(r.status))}<span class="pill neutral plain">${esc(r.category)}</span></div>
    <h3>${esc(r.headline ?? 'Untitled')}</h3>
    <span class="sub">Template: ${esc(r.template ?? '—')}</span>
    ${r.renderedAt ? `<span class="sub">Rendered ${esc(fmtTime(r.renderedAt))}</span>` : ''}
    ${r.errorMessage ? `<span class="sub tone-bad">${esc(r.errorMessage)}</span>` : ''}
  </div>
  <div class="card-foot">
    ${r.imageR2Key ? `<a href="/media/graphics/${esc(r.id)}" target="_blank" rel="noopener">Open full size</a>` : '<span></span>'}
    <form method="post" action="/graphics/${esc(r.id)}/render">
      <button class="btn btn-sm ${r.imageR2Key ? 'btn-ghost' : ''}" type="submit">${r.imageR2Key ? 'Regenerate' : 'Render'}</button>
    </form>
  </div>
</article>`;
    })
    .join('');

  return layout({
    title: 'Graphics Library',
    active: '/graphics',
    email,
    body: stack(
      pageHead('Graphics Library', 'Generated graphics are stored in a private bucket. They are for review only and are not public until published.'),
      message ? messageAlert(message) : '',
      cards
        ? `<div class="grid grid-cards">${cards}</div>`
        : card(emptyState('image', 'No graphics yet', 'Use "Create graphic" on a news item to render one.')),
    ),
  });
}
