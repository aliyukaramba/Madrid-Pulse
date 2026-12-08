// Design tokens and base styles. Light is the default; dark follows the system unless the user chooses.
// Colours are defined once as variables, so both themes stay consistent.
export const STYLES = `
:root {
  color-scheme: light;
  --bg: #f4f6fb; --surface: #ffffff; --surface-2: #f8fafd; --ink: #0b1d3a; --ink-2: #33415c; --muted: #5b6883;
  --line: #e2e7f0; --line-2: #eef2f7; --gold: #b8912a; --gold-soft: rgba(184,145,42,.14);
  --navy: #0b1d3a; --navy-2: #13294d; --side-ink: #d9e1f0; --side-muted: #8795b3;
  --ok: #15803d; --ok-soft: #e7f6ec; --warn: #b45309; --warn-soft: #fdf3e4; --bad: #b91c1c; --bad-soft: #fdeaea;
  --neutral-soft: #eef2f7; --focus: 0 0 0 3px rgba(184,145,42,.35);
  --shadow: 0 1px 2px rgba(11,29,58,.05), 0 6px 18px rgba(11,29,58,.06);
  --radius: 14px; --chart: #d4a93a;
}
@media (prefers-color-scheme: dark) {
  :root:not([data-theme="light"]) {
    color-scheme: dark;
    --bg: #060f1e; --surface: #0c1a31; --surface-2: #10213d; --ink: #eef2f9; --ink-2: #c5d0e4; --muted: #8fa0bf;
    --line: #1d2f4d; --line-2: #172a46; --gold: #e0b84a; --gold-soft: rgba(224,184,74,.14);
    --navy: #091629; --navy-2: #0f2140; --side-ink: #d9e1f0; --side-muted: #7f90b0;
    --ok: #4ade80; --ok-soft: rgba(74,222,128,.12); --warn: #fbbf24; --warn-soft: rgba(251,191,36,.12);
    --bad: #f87171; --bad-soft: rgba(248,113,113,.12); --neutral-soft: #15263f; --focus: 0 0 0 3px rgba(224,184,74,.35);
    --shadow: 0 1px 2px rgba(0,0,0,.35), 0 8px 24px rgba(0,0,0,.25); --chart: #e0b84a;
  }
}
:root[data-theme="dark"] {
  color-scheme: dark;
  --bg: #060f1e; --surface: #0c1a31; --surface-2: #10213d; --ink: #eef2f9; --ink-2: #c5d0e4; --muted: #8fa0bf;
  --line: #1d2f4d; --line-2: #172a46; --gold: #e0b84a; --gold-soft: rgba(224,184,74,.14);
  --navy: #091629; --navy-2: #0f2140; --side-ink: #d9e1f0; --side-muted: #7f90b0;
  --ok: #4ade80; --ok-soft: rgba(74,222,128,.12); --warn: #fbbf24; --warn-soft: rgba(251,191,36,.12);
  --bad: #f87171; --bad-soft: rgba(248,113,113,.12); --neutral-soft: #15263f; --focus: 0 0 0 3px rgba(224,184,74,.35);
  --shadow: 0 1px 2px rgba(0,0,0,.35), 0 8px 24px rgba(0,0,0,.25); --chart: #e0b84a;
}
* { box-sizing: border-box; }
html, body { margin: 0; }
body {
  font: 14px/1.55 system-ui, -apple-system, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif;
  background: var(--bg); color: var(--ink); -webkit-font-smoothing: antialiased;
}
a { color: var(--gold); text-decoration: none; }
a:hover { text-decoration: underline; }
h1, h2, h3 { margin: 0; letter-spacing: -.01em; }
code, .mono { font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace; font-size: 12.5px; word-break: break-all; }
.icon { flex: none; }
:focus-visible { outline: none; box-shadow: var(--focus); border-radius: 8px; }

/* Shell */
.shell { display: grid; grid-template-columns: 248px minmax(0, 1fr); min-height: 100vh; }
.sidebar { background: var(--navy); color: var(--side-ink); padding: 22px 14px; display: flex; flex-direction: column; gap: 22px; position: sticky; top: 0; height: 100vh; overflow-y: auto; }
.brand { display: flex; align-items: center; gap: 10px; padding: 0 10px; color: #fff; font-weight: 700; letter-spacing: .02em; }
.brand-mark { width: 34px; height: 34px; border-radius: 10px; background: linear-gradient(135deg, #e7c25c, #b8912a); color: #0b1d3a; display: grid; place-items: center; font-weight: 800; font-size: 13px; }
.brand small { display: block; font-weight: 500; font-size: 11px; color: var(--side-muted); letter-spacing: .04em; }
.nav-group { display: flex; flex-direction: column; gap: 2px; }
.nav-label { font-size: 11px; text-transform: uppercase; letter-spacing: .09em; color: var(--side-muted); padding: 0 12px 6px; }
.nav-link { display: flex; align-items: center; gap: 11px; padding: 9px 12px; border-radius: 10px; color: var(--side-ink); font-weight: 500; position: relative; }
.nav-link:hover { background: rgba(255,255,255,.06); text-decoration: none; color: #fff; }
.nav-link.active { background: rgba(224,184,74,.16); color: #fff; }
.nav-link.active::before { content: ""; position: absolute; left: -14px; top: 8px; bottom: 8px; width: 3px; border-radius: 3px; background: var(--gold); }
.nav-link .soon { margin-left: auto; font-size: 10px; text-transform: uppercase; letter-spacing: .06em; color: var(--side-muted); border: 1px solid rgba(255,255,255,.14); border-radius: 999px; padding: 1px 7px; }
.side-foot { margin-top: auto; font-size: 11.5px; color: var(--side-muted); padding: 0 12px; line-height: 1.5; }
.main { min-width: 0; display: flex; flex-direction: column; }
.topbar { display: flex; align-items: center; justify-content: flex-end; gap: 10px; padding: 14px 32px; border-bottom: 1px solid var(--line); background: var(--surface); position: sticky; top: 0; z-index: 5; }
.topbar .who { display: flex; align-items: center; gap: 8px; color: var(--muted); font-size: 13px; padding: 6px 10px; border: 1px solid var(--line); border-radius: 999px; }
.content { padding: 28px 32px 48px; width: 100%; max-width: 1240px; }

/* Buttons and inputs */
.btn { display: inline-flex; align-items: center; gap: 8px; font: inherit; font-weight: 600; font-size: 13.5px; padding: 9px 14px; border-radius: 10px; border: 1px solid transparent; cursor: pointer; background: var(--gold); color: #0b1d3a; transition: filter .15s, background .15s; white-space: nowrap; }
.btn:hover { filter: brightness(1.05); text-decoration: none; }
.btn-ghost { background: transparent; color: var(--ink-2); border-color: var(--line); }
.btn-ghost:hover { background: var(--surface-2); filter: none; }
.btn-danger { background: var(--bad); color: #fff; }
.btn-sm { padding: 6px 10px; font-size: 12.5px; border-radius: 8px; }
.btn-block { width: 100%; justify-content: center; }
input[type=text], input[type=email], input[type=password], input[type=number], select, textarea {
  font: inherit; color: var(--ink); background: var(--surface); border: 1px solid var(--line); border-radius: 10px; padding: 9px 12px; min-width: 0; width: 100%;
}
input[type=file] { font: inherit; color: var(--muted); }
input:focus, select:focus, textarea:focus { outline: none; border-color: var(--gold); box-shadow: var(--focus); }
.field { display: flex; flex-direction: column; gap: 6px; }
.field > span:first-child { font-weight: 600; font-size: 13px; color: var(--ink-2); }
.hint { font-size: 12px; color: var(--muted); }
.check { display: flex; align-items: center; gap: 10px; font-weight: 500; color: var(--ink-2); cursor: pointer; }
.check input { width: 16px; height: 16px; accent-color: var(--gold); }
.switch { position: relative; display: inline-flex; flex: none; width: 42px; height: 24px; }
.switch input { opacity: 0; width: 0; height: 0; position: absolute; }
.switch span { position: absolute; inset: 0; background: var(--line); border-radius: 999px; transition: background .2s; cursor: pointer; }
.switch span::after { content: ""; position: absolute; width: 18px; height: 18px; left: 3px; top: 3px; border-radius: 50%; background: #fff; transition: transform .2s; box-shadow: 0 1px 2px rgba(0,0,0,.2); }
.switch input:checked + span { background: var(--gold); }
.switch input:checked + span::after { transform: translateX(18px); }
.switch input:focus-visible + span { box-shadow: var(--focus); }
.form-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(220px, 1fr)); gap: 16px; }
.form-actions { display: flex; gap: 10px; align-items: center; flex-wrap: wrap; }

/* Page furniture */
.page-head { display: flex; align-items: flex-end; justify-content: space-between; gap: 16px; flex-wrap: wrap; margin-bottom: 22px; }
.page-head h1 { font-size: 26px; font-weight: 700; }
.page-head p { margin: 4px 0 0; color: var(--muted); max-width: 640px; }
.section-title { font-size: 15px; font-weight: 700; margin: 28px 0 12px; display: flex; align-items: center; gap: 8px; }
.section-title .hint { font-weight: 500; }
.stack { display: flex; flex-direction: column; gap: 18px; }
.row { display: flex; align-items: center; gap: 12px; flex-wrap: wrap; }
.spacer { flex: 1; }
.muted { color: var(--muted); }

/* Cards and stats */
.card { background: var(--surface); border: 1px solid var(--line); border-radius: var(--radius); box-shadow: var(--shadow); }
.card-pad { padding: 20px 22px; }
.card-head { display: flex; align-items: center; justify-content: space-between; gap: 12px; padding: 16px 22px; border-bottom: 1px solid var(--line-2); }
.card-head h2 { font-size: 14.5px; font-weight: 700; }
.grid { display: grid; gap: 16px; }
.grid-4 { grid-template-columns: repeat(auto-fit, minmax(190px, 1fr)); }
.grid-2 { grid-template-columns: repeat(auto-fit, minmax(300px, 1fr)); }
.grid-cards { grid-template-columns: repeat(auto-fill, minmax(260px, 1fr)); }
.stat { padding: 18px 20px; display: flex; flex-direction: column; gap: 6px; }
.stat-top { display: flex; align-items: center; justify-content: space-between; color: var(--muted); font-size: 12.5px; font-weight: 600; }
.stat-icon { width: 30px; height: 30px; border-radius: 9px; display: grid; place-items: center; background: var(--gold-soft); color: var(--gold); }
.stat-value { font-size: 28px; font-weight: 700; letter-spacing: -.02em; line-height: 1.1; }
.stat-hint { font-size: 12px; color: var(--muted); }
.kv { display: grid; grid-template-columns: minmax(150px, 220px) 1fr; gap: 10px 16px; padding: 18px 22px; margin: 0; }
.kv dt { color: var(--muted); font-size: 13px; }
.kv dd { margin: 0; font-size: 13.5px; word-break: break-word; }

/* Status */
.pill { display: inline-flex; align-items: center; gap: 6px; font-size: 12px; font-weight: 600; padding: 3px 10px; border-radius: 999px; background: var(--neutral-soft); color: var(--ink-2); white-space: nowrap; }
.pill::before { content: ""; width: 7px; height: 7px; border-radius: 50%; background: currentColor; opacity: .9; }
.pill.ok { background: var(--ok-soft); color: var(--ok); }
.pill.warn { background: var(--warn-soft); color: var(--warn); }
.pill.bad { background: var(--bad-soft); color: var(--bad); }
.pill.neutral { background: var(--neutral-soft); color: var(--muted); }
.pill.plain::before { display: none; }
.tone-ok { color: var(--ok); } .tone-warn { color: var(--warn); } .tone-bad { color: var(--bad); }

.alert { display: flex; gap: 12px; align-items: flex-start; padding: 13px 16px; border-radius: 12px; border: 1px solid var(--line); background: var(--surface); margin-bottom: 18px; }
.alert strong { display: block; margin-bottom: 2px; }
.alert.info { border-color: var(--line); }
.alert.warn { background: var(--warn-soft); border-color: transparent; color: var(--ink); }
.alert.warn .icon { color: var(--warn); }
.alert.bad { background: var(--bad-soft); border-color: transparent; color: var(--ink); }
.alert.bad .icon { color: var(--bad); }
.alert.ok { background: var(--ok-soft); border-color: transparent; color: var(--ink); }
.alert.ok .icon { color: var(--ok); }

/* Tables */
.table-wrap { background: var(--surface); border: 1px solid var(--line); border-radius: var(--radius); box-shadow: var(--shadow); overflow-x: auto; }
table { width: 100%; border-collapse: separate; border-spacing: 0; font-size: 13.5px; }
th { text-align: left; font-size: 11.5px; text-transform: uppercase; letter-spacing: .07em; color: var(--muted); font-weight: 700; background: var(--surface-2); padding: 11px 16px; border-bottom: 1px solid var(--line); white-space: nowrap; }
td { padding: 13px 16px; border-bottom: 1px solid var(--line-2); vertical-align: top; }
tr:last-child td { border-bottom: none; }
tbody tr:hover td { background: var(--surface-2); }
td .sub { color: var(--muted); font-size: 12.5px; margin-top: 2px; }
td.num, th.num { text-align: right; }

/* Details / disclosure */
details.edit { margin-top: 8px; }
details.edit > summary { cursor: pointer; color: var(--gold); font-weight: 600; font-size: 13px; list-style: none; display: inline-flex; align-items: center; gap: 6px; }
details.edit > summary::-webkit-details-marker { display: none; }
details.edit[open] > summary { margin-bottom: 10px; }
details.edit form { display: grid; grid-template-columns: repeat(auto-fit, minmax(170px, 1fr)); gap: 10px; align-items: end; }

/* Empty state */
.empty { text-align: center; padding: 42px 20px; color: var(--muted); }
.empty .icon { color: var(--gold); margin-bottom: 10px; }
.empty h3 { font-size: 15px; color: var(--ink); margin-bottom: 4px; }
.empty p { margin: 0 auto; max-width: 460px; }

/* Graphics */
.thumb { aspect-ratio: 16 / 10; background: var(--navy); display: grid; place-items: center; border-bottom: 1px solid var(--line); overflow: hidden; }
.thumb img { width: 100%; height: 100%; object-fit: contain; display: block; }
.thumb .none { color: var(--side-muted); display: flex; flex-direction: column; align-items: center; gap: 6px; font-size: 12px; }
.card-body { padding: 16px 18px; display: flex; flex-direction: column; gap: 10px; flex: 1; }
.card-body h3 { font-size: 14.5px; line-height: 1.4; }
.card-foot { padding: 12px 18px; border-top: 1px solid var(--line-2); display: flex; align-items: center; justify-content: space-between; gap: 10px; }

/* Chart */
.chart-wrap { overflow-x: auto; }
.chart { width: 100%; min-width: 520px; height: 200px; display: block; }
.chart text { fill: var(--muted); font-size: 11px; }
.chart .grid-line { stroke: var(--line); stroke-width: 1; }

/* Login */
.auth { min-height: 100vh; display: grid; place-items: center; padding: 24px; background: radial-gradient(1200px 500px at 50% -10%, rgba(224,184,74,.18), transparent), var(--bg); }
.auth-card { width: 100%; max-width: 400px; padding: 32px 30px 26px; }
.auth-card .brand { color: var(--ink); padding: 0; margin-bottom: 22px; }
.auth-card .brand small { color: var(--muted); }
.auth-card .brand-mark { background: linear-gradient(135deg, #0b1d3a, #13294d); color: var(--gold); }
.auth-card h1 { font-size: 20px; margin-bottom: 4px; }
.auth-card .lead { color: var(--muted); margin-bottom: 20px; }
.auth-foot { margin-top: 18px; font-size: 12px; color: var(--muted); text-align: center; }

/* Page extras */
.page-head { margin-bottom: 0; }
.stat-value.small { font-size: 18px; line-height: 1.3; padding-top: 6px; }
.hidden-form { display: none; }
.num-input { width: 84px; }
.post-text { white-space: pre-wrap; max-width: 520px; word-break: break-word; }
.sub { display: block; color: var(--muted); font-size: 12.5px; margin-top: 3px; }
.sub-link { display: inline-block; margin-top: 6px; font-size: 12.5px; }
.row-actions { display: flex; gap: 8px; flex-wrap: wrap; align-items: center; }
.row-actions form { margin: 0; }
.graphic { display: flex; flex-direction: column; overflow: hidden; }
.toggle { display: flex; gap: 14px; align-items: flex-start; cursor: pointer; }
.toggle-text { display: flex; flex-direction: column; gap: 2px; }
.toggle-text strong { font-weight: 600; }
.toggle.danger strong { color: var(--bad); }
.table-wrap.scroll { max-height: 70vh; overflow: auto; }
thead th { position: sticky; top: 0; z-index: 1; }
.section-title { margin: 6px 0 12px; }

/* Responsive */
@media (max-width: 900px) {
  .shell { grid-template-columns: 1fr; }
  .sidebar { position: static; height: auto; flex-direction: column; padding: 16px; }
  .nav-groups { display: flex; gap: 10px; overflow-x: auto; padding-bottom: 4px; }
  .nav-group { flex-direction: row; flex: none; }
  .nav-label { display: none; }
  .nav-link { white-space: nowrap; }
  .nav-link.active::before { display: none; }
  .side-foot { display: none; }
  .topbar { padding: 12px 16px; }
  .content { padding: 20px 16px 40px; }
  .kv { grid-template-columns: 1fr; }
}
@media (max-width: 560px) {
  .page-head h1 { font-size: 22px; }
  .stat-value { font-size: 24px; }
  .topbar .who span.label { display: none; }
}
@media (prefers-reduced-motion: reduce) { * { transition: none !important; } }
`;
