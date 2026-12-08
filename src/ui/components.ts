// Small presentational helpers shared by every page. All user-supplied text goes through esc().
import { icon, type IconName } from './icons';

export function esc(value: unknown): string {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function fmtTime(ms: number | null): string {
  if (ms === null) return '—';
  return new Date(ms).toLocaleString('en-GB', { timeZone: 'Africa/Lagos', dateStyle: 'medium', timeStyle: 'short' }) + ' WAT';
}

export type Tone = 'ok' | 'warn' | 'bad' | 'neutral';

export function statusTone(status: string): Tone {
  if (status === 'CONNECTED' || status === 'OK' || status === 'SUCCESS') return 'ok';
  if (status === 'NOT_CONNECTED' || status === 'MOCK' || status === 'RATE_LIMITED') return 'warn';
  return 'bad';
}

export function pill(label: string, tone: Tone = 'neutral'): string {
  return `<span class="pill ${tone}">${esc(label)}</span>`;
}

export function stat(o: { label: string; value: string | number; icon: IconName; hint?: string; tone?: Tone }): string {
  const small = typeof o.value === 'string' && o.value.length > 8 ? ' small' : '';
  return (
    `<div class="card stat">` +
    `<div class="stat-top"><span>${esc(o.label)}</span><span class="stat-icon">${icon(o.icon, 16)}</span></div>` +
    `<div class="stat-value${small}">${esc(o.value)}</div>` +
    (o.hint ? `<div class="stat-hint tone-${o.tone ?? 'neutral'}">${esc(o.hint)}</div>` : '') +
    `</div>`
  );
}

export function alert(tone: 'info' | 'ok' | 'warn' | 'bad', title: string, text?: string): string {
  const name: IconName = tone === 'ok' ? 'check' : tone === 'info' ? 'shield' : 'alert';
  return (
    `<div class="alert ${tone}" role="${tone === 'bad' ? 'alert' : 'status'}">${icon(name, 18)}` +
    `<div><strong>${esc(title)}</strong>${text ? `<span>${esc(text)}</span>` : ''}</div></div>`
  );
}

export function pageHead(title: string, subtitle: string): string {
  return `<div class="page-head"><div><h1>${esc(title)}</h1><p>${esc(subtitle)}</p></div></div>`;
}

export function emptyState(name: IconName, title: string, text: string): string {
  return `<div class="empty">${icon(name, 32)}<h3>${esc(title)}</h3><p>${esc(text)}</p></div>`;
}

export function card(inner: string, cls = ''): string {
  return `<section class="card ${cls}">${inner}</section>`;
}

export function cardHead(title: string, aside = ''): string {
  return `<div class="card-head"><h2>${esc(title)}</h2>${aside}</div>`;
}

export function table(headers: string[], rowsHtml: string, scroll = false): string {
  const head = headers.map((h) => `<th>${esc(h)}</th>`).join('');
  return `<div class="table-wrap${scroll ? ' scroll' : ''}"><table><thead><tr>${head}</tr></thead><tbody>${rowsHtml}</tbody></table></div>`;
}

export function stack(...parts: string[]): string {
  return `<div class="stack">${parts.filter(Boolean).join('')}</div>`;
}

// Simple bar chart as inline SVG (no script). Colours come from CSS variables.
export function barChart(points: { label: string; value: number }[]): string {
  const W = 640;
  const H = 200;
  const padL = 36;
  const padB = 26;
  const padT = 14;
  const innerW = W - padL - 6;
  const innerH = H - padT - padB;
  const max = Math.max(1, ...points.map((p) => p.value));
  const slot = innerW / Math.max(points.length, 1);
  const barW = Math.min(44, slot * 0.56);

  const grid = [0, 0.5, 1]
    .map((f) => {
      const y = padT + innerH - innerH * f;
      return (
        `<line class="grid-line" x1="${padL}" x2="${W - 6}" y1="${y.toFixed(1)}" y2="${y.toFixed(1)}"/>` +
        `<text x="${padL - 8}" y="${(y + 4).toFixed(1)}" text-anchor="end">${Math.round(max * f)}</text>`
      );
    })
    .join('');

  const bars = points
    .map((p, i) => {
      const h = (p.value / max) * innerH;
      const x = padL + slot * i + (slot - barW) / 2;
      const y = padT + innerH - h;
      const cx = (x + barW / 2).toFixed(1);
      return (
        `<rect x="${x.toFixed(1)}" y="${y.toFixed(1)}" width="${barW.toFixed(1)}" height="${h.toFixed(1)}" rx="5" style="fill:var(--chart)">` +
        `<title>${esc(p.label)}: ${p.value}</title></rect>` +
        `<text x="${cx}" y="${H - 8}" text-anchor="middle">${esc(p.label)}</text>` +
        (p.value ? `<text x="${cx}" y="${(y - 6).toFixed(1)}" text-anchor="middle" style="fill:var(--ink-2);font-weight:600">${p.value}</text>` : '')
      );
    })
    .join('');

  return `<div class="chart-wrap"><svg class="chart" viewBox="0 0 ${W} ${H}" role="img" aria-label="Posts detected per day, last 7 days">${grid}${bars}</svg></div>`;
}
