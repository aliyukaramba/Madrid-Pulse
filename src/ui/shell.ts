// Page chrome: the document wrapper, the sidebar and the top bar.
import { esc } from './components';
import { icon } from './icons';
import { STYLES } from './theme';

export const NAV_ITEMS = [
  { href: '/overview', label: 'Overview', phase: 1, group: 'Monitor', icon: 'home', soon: false },
  { href: '/news', label: 'Live News Feed', phase: 1, group: 'Monitor', icon: 'news', soon: false },
  { href: '/content', label: 'AI Content Studio', phase: 3, group: 'Create', icon: 'sparkles', soon: true },
  { href: '/graphics', label: 'Graphics Library', phase: 1, group: 'Create', icon: 'image', soon: false },
  { href: '/published', label: 'Published Posts', phase: 5, group: 'Create', icon: 'send', soon: true },
  { href: '/players', label: 'Player Database', phase: 1, group: 'Manage', icon: 'users', soon: false },
  { href: '/settings', label: 'Automation Settings', phase: 1, group: 'Manage', icon: 'sliders', soon: false },
  { href: '/connections', label: 'API Connections', phase: 1, group: 'Manage', icon: 'plug', soon: false },
  { href: '/logs', label: 'Activity Logs', phase: 1, group: 'System', icon: 'logs', soon: false },
  { href: '/account', label: 'Account Settings', phase: 1, group: 'System', icon: 'user', soon: false },
] as const;

// Full HTML document. The theme script is same-origin, so the CSP needs no inline script.
export function htmlDocument(opts: { title: string; body: string }): string {
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex,nofollow">
<title>${esc(opts.title)} · MadridPulse AI</title>
<style>${STYLES}</style>
<script src="/static/theme.js"></script>
</head>
<body>
${opts.body}
</body>
</html>`;
}

export function layout(opts: { title: string; body: string; active?: string; email?: string }): string {
  const groups = [...new Set(NAV_ITEMS.map((i) => i.group))];
  const nav = groups
    .map((group) => {
      const links = NAV_ITEMS.filter((i) => i.group === group)
        .map((item) => {
          const active = opts.active === item.href;
          return (
            `<a class="nav-link${active ? ' active' : ''}" href="${item.href}"${active ? ' aria-current="page"' : ''}>` +
            `${icon(item.icon, 18)}<span>${esc(item.label)}</span>` +
            (item.soon ? '<span class="soon">Soon</span>' : '') +
            `</a>`
          );
        })
        .join('');
      return `<div class="nav-group"><div class="nav-label">${esc(group)}</div>${links}</div>`;
    })
    .join('');

  return htmlDocument({
    title: opts.title,
    body: `<div class="shell">
  <aside class="sidebar">
    <div class="brand"><span class="brand-mark">MP</span><span>MadridPulse AI<small>Unofficial news monitor</small></span></div>
    <nav class="nav-groups" aria-label="Main">${nav}</nav>
    <div class="side-foot">Unofficial fan-run tool. Not affiliated with or operated by Real Madrid CF.</div>
  </aside>
  <div class="main">
    <header class="topbar">
      <span class="who">${icon('user', 16)}<span class="label">${esc(opts.email ?? '')}</span></span>
      <button class="btn btn-ghost btn-sm" type="button" data-theme-toggle aria-label="Switch light or dark theme">${icon('moon', 16)}<span class="label">Theme</span></button>
      <form method="post" action="/logout" style="margin:0">
        <button class="btn btn-ghost btn-sm" type="submit">${icon('logout', 16)}<span class="label">Sign out</span></button>
      </form>
    </header>
    <main class="content" id="main">${opts.body}</main>
  </div>
</div>`,
  });
}
