// Template layouts as SVG. Each takes verified data only. Callers must have passed the source-verification
// guardrails. Missing photos are drawn as an initials tile, never as a generated portrait.
import { clip, photo, rect, svgDocument, text, wrap } from './svg';
import { PALETTE } from './palette';

export type TemplateName = 'STARTING_XI' | 'SQUAD' | 'MATCHDAY' | 'MATCH_RESULT' | 'PLAYER' | 'INJURY';

export interface PlayerCard {
  name: string;
  position: 'GK' | 'DF' | 'MF' | 'FW' | null;
  shirtNumber: number | null;
  /** Data URL of an authorised, validated photo, or null for the typographic tile. */
  photoDataUrl: string | null;
}

export interface TemplateData {
  headline: string;
  caption?: string;
  opponent?: string | null;
  competition?: string | null;
  kickoff?: string | null;
  stadium?: string | null;
  score?: string | null;
  formation?: string | null;
  dateLabel?: string | null;
  players?: PlayerCard[];
  injuryNote?: string | null;
  /** Optional AI background as a data URL. Null uses the gradient. */
  background?: string | null;
}

export const SPECS: Record<TemplateName, { width: number; height: number }> = {
  STARTING_XI: { width: 1080, height: 1350 },
  SQUAD: { width: 1080, height: 1350 },
  MATCHDAY: { width: 1200, height: 675 },
  MATCH_RESULT: { width: 1200, height: 675 },
  PLAYER: { width: 1200, height: 675 },
  INJURY: { width: 1200, height: 675 },
};

function header(width: number, title: string, subtitle: string | null | undefined): string {
  return (
    text(48, 84, clip(title.toUpperCase(), 40), { size: 46, weight: 700, fill: PALETTE.white }) +
    (subtitle ? text(48, 124, clip(subtitle, 90), { size: 22, fill: PALETTE.gold }) : '') +
    rect(48, 144, width - 96, 3, { fill: PALETTE.gold })
  );
}

function footer(width: number, height: number): string {
  return (
    text(48, height - 28, 'UNOFFICIAL FAN NEWS MONITOR', { size: 16, fill: PALETTE.muted }) +
    text(width - 48, height - 28, 'Not affiliated with Real Madrid CF', { size: 16, fill: PALETTE.muted, anchor: 'end' })
  );
}

/** Photo when authorised, otherwise a navy tile with initials. Border gold for highlighted players. */
function tile(id: string, x: number, y: number, w: number, h: number, p: PlayerCard, highlight: boolean): string {
  const size = w - 24;
  const imgX = x + 12;
  const imgY = y + 12;
  const initials = p.name.split(/\s+/).map((part) => part[0] ?? '').join('').slice(0, 2).toUpperCase() || '?';
  const picture = p.photoDataUrl
    ? photo(id, imgX, imgY, size, p.photoDataUrl, 10)
    : rect(imgX, imgY, size, size, { fill: PALETTE.navyDeep, rx: 10 }) +
      text(imgX + size / 2, imgY + size / 2 + 18, initials, { size: 48, weight: 700, fill: PALETTE.gold, anchor: 'middle' });
  const label = p.shirtNumber !== null ? `${p.shirtNumber}  ${p.name}` : p.name;
  return (
    rect(x, y, w, h, { stroke: highlight ? PALETTE.gold : PALETTE.muted, strokeWidth: highlight ? 3 : 1, rx: 14 }) +
    picture +
    text(x + w / 2, imgY + size + 34, clip(label, Math.floor(w / 12)), { size: 20, weight: 700, fill: PALETTE.white, anchor: 'middle' }) +
    text(x + w / 2, imgY + size + 60, p.position ?? '', { size: 16, fill: PALETTE.gold, anchor: 'middle' })
  );
}

function startingXi(d: TemplateData): string {
  const { width, height } = SPECS.STARTING_XI;
  const players = (d.players ?? []).slice(0, 11);
  const cols = 4;
  const w = 220;
  const h = w + 70; // photo square plus name and position lines
  const gap = 20;
  const startX = (width - (cols * w + (cols - 1) * gap)) / 2;
  const subtitle = [d.opponent && `vs ${d.opponent}`, d.dateLabel, d.formation && `Formation ${d.formation}`].filter(Boolean).join('  ·  ');
  const tiles = players.map((p, i) => {
    const col = i % cols;
    const row = Math.floor(i / cols);
    return tile(`xi${i}`, startX + col * (w + gap), 170 + row * (h + 16), w, h, p, p.position === 'GK');
  });
  const empty = players.length === 0 ? text(width / 2, 400, 'Starting eleven not yet verified', { size: 24, fill: PALETTE.muted, anchor: 'middle' }) : '';
  return svgDocument(width, height, header(width, d.headline, subtitle) + tiles.join('') + empty + footer(width, height), d.background);
}

function squad(d: TemplateData): string {
  const { width, height } = SPECS.SQUAD;
  const groups: [string, PlayerCard['position']][] = [['Goalkeepers', 'GK'], ['Defenders', 'DF'], ['Midfielders', 'MF'], ['Forwards', 'FW']];
  const w = 140;
  const h = w + 70;
  const perRow = 7;
  let y = 170;
  let body = '';
  for (const [label, pos] of groups) {
    const list = (d.players ?? []).filter((p) => p.position === pos);
    if (list.length === 0) continue;
    body += text(48, y, label.toUpperCase(), { size: 18, weight: 700, fill: PALETTE.gold });
    y += 16;
    list.forEach((p, i) => {
      const col = i % perRow;
      const row = Math.floor(i / perRow);
      body += tile(`sq${pos}${i}`, 48 + col * (w + 12), y + row * (h + 12), w, h, p, false);
    });
    y += Math.ceil(list.length / perRow) * (h + 12) + 16;
  }
  return svgDocument(width, height, header(width, d.headline, d.dateLabel ?? null) + body + footer(width, height), d.background);
}

function matchday(d: TemplateData): string {
  const { width, height } = SPECS.MATCHDAY;
  const rows = ([
    ['Opponent', d.opponent],
    ['Competition', d.competition],
    ['Date', d.dateLabel],
    ['Kick-off', d.kickoff],
    ['Stadium', d.stadium],
  ] as [string, string | null | undefined][]).filter((r): r is [string, string] => Boolean(r[1]));
  const body = rows
    .map(([k, v], i) => text(60, 200 + i * 70, k.toUpperCase(), { size: 20, weight: 700, fill: PALETTE.gold }) + text(300, 200 + i * 70, clip(v, 40), { size: 34, weight: 700, fill: PALETTE.white }))
    .join('');
  return svgDocument(width, height, header(width, d.headline, 'MATCHDAY') + body + footer(width, height), d.background);
}

function matchResult(d: TemplateData): string {
  const { width, height } = SPECS.MATCH_RESULT;
  const body =
    text(width / 2, 320, d.opponent ? clip(d.opponent, 40) : 'Final score', { size: 36, fill: PALETTE.muted, anchor: 'middle' }) +
    text(width / 2, 470, d.score ?? 'Score not verified', { size: 120, weight: 700, fill: d.score ? PALETTE.gold : PALETTE.muted, anchor: 'middle' });
  return svgDocument(width, height, header(width, d.headline, [d.competition, d.dateLabel].filter(Boolean).join('  ·  ') || null) + body + footer(width, height), d.background);
}

function singlePlayer(d: TemplateData, note: string, title: string, subtitle: string | null): string {
  const { width, height } = SPECS.PLAYER;
  const p = d.players?.[0];
  const lines = wrap(note, 46, 6);
  const picture = p ? tile('solo', 80, 180, 320, 400, p, true) : '';
  const noteText = lines.map((line, i) => text(460, 260 + i * 40, line, { size: 26, fill: PALETTE.white })).join('');
  return svgDocument(width, height, header(width, title, subtitle) + picture + noteText + footer(width, height), d.background);
}

function playerAnnouncement(d: TemplateData): string {
  return singlePlayer(d, d.caption ?? '', d.headline, d.dateLabel ?? null);
}

function injury(d: TemplateData): string {
  return singlePlayer(d, d.injuryNote ?? d.caption ?? '', d.headline, 'INJURY UPDATE');
}

export function buildTemplate(name: TemplateName, data: TemplateData): string {
  switch (name) {
    case 'STARTING_XI': return startingXi(data);
    case 'SQUAD': return squad(data);
    case 'MATCHDAY': return matchday(data);
    case 'MATCH_RESULT': return matchResult(data);
    case 'PLAYER': return playerAnnouncement(data);
    case 'INJURY': return injury(data);
  }
}

/** Maps a news category to the template that renders it. Categories without a template return null. */
export function templateForCategory(category: string): TemplateName | null {
  switch (category) {
    case 'STARTING_XI': return 'STARTING_XI';
    case 'SQUAD_ANNOUNCEMENT': return 'SQUAD';
    case 'MATCHDAY': return 'MATCHDAY';
    case 'MATCH_RESULT': return 'MATCH_RESULT';
    case 'PLAYER_ANNOUNCEMENT': return 'PLAYER';
    case 'INJURY_UPDATE': return 'INJURY';
    default: return null;
  }
}
