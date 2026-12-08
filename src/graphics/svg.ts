// Small SVG builders. Every text value is XML-escaped, so player names and post text cannot inject markup.
export function esc(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/** Truncates to a maximum length, adding an ellipsis. */
export function clip(value: string, max: number): string {
  const v = value.trim();
  return v.length > max ? `${v.slice(0, Math.max(0, max - 1))}…` : v;
}

/** Word-wraps to a line length and line count. Overflow ends with an ellipsis on the last line. */
export function wrap(value: string, lineChars: number, maxLines: number): string[] {
  const words = value.trim().split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  let current = '';
  for (const w of words) {
    const candidate = current ? `${current} ${w}` : w;
    if (candidate.length <= lineChars) {
      current = candidate;
    } else {
      if (current) lines.push(current);
      current = w.length > lineChars ? clip(w, lineChars) : w;
    }
  }
  if (current) lines.push(current);
  if (lines.length > maxLines) {
    const kept = lines.slice(0, maxLines);
    kept[maxLines - 1] = clip(kept[maxLines - 1] + ' ' + lines.slice(maxLines).join(' '), lineChars);
    return kept;
  }
  return lines;
}

export function text(x: number, y: number, value: string, opts: { size: number; weight?: 400 | 700; fill: string; anchor?: 'start' | 'middle' | 'end' }): string {
  const weight = opts.weight ?? 400;
  const anchor = opts.anchor ?? 'start';
  return `<text x="${x}" y="${y}" font-family="Inter" font-size="${opts.size}" font-weight="${weight}" fill="${opts.fill}" text-anchor="${anchor}">${esc(value)}</text>`;
}

export function rect(x: number, y: number, w: number, h: number, opts: { fill?: string; stroke?: string; strokeWidth?: number; rx?: number }): string {
  return `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${opts.rx ?? 0}" fill="${opts.fill ?? 'none'}" stroke="${opts.stroke ?? 'none'}" stroke-width="${opts.strokeWidth ?? 0}"/>`;
}

/** A photo clipped to a rounded square. dataUrl must be a validated image data URL. */
export function photo(id: string, x: number, y: number, size: number, dataUrl: string, rx: number): string {
  return `<clipPath id="${id}"><rect x="${x}" y="${y}" width="${size}" height="${size}" rx="${rx}"/></clipPath>` +
    `<image x="${x}" y="${y}" width="${size}" height="${size}" href="${dataUrl}" preserveAspectRatio="xMidYMid slice" clip-path="url(#${id})"/>`;
}

export function svgDocument(width: number, height: number, body: string, backgroundDataUrl?: string | null): string {
  const art = backgroundDataUrl
    ? `<image x="0" y="0" width="${width}" height="${height}" href="${backgroundDataUrl}" preserveAspectRatio="xMidYMid slice"/>` +
      // Dark overlay keeps text legible over any artwork.
      `<rect width="${width}" height="${height}" fill="#05101f" fill-opacity="0.6"/>`
    : `<rect width="${width}" height="${height}" fill="url(#bg)"/>`;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">` +
    `<defs><linearGradient id="bg" x1="0" y1="0" x2="0.6" y2="1"><stop offset="0" stop-color="#0b1d3a"/><stop offset="1" stop-color="#05101f"/></linearGradient></defs>` +
    art +
    body +
    `</svg>`;
}
