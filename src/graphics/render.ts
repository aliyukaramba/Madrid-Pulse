// Renders SVG to PNG with resvg (WASM). Fonts are bundled TTF files; resvg cannot read WOFF.
import { Resvg, initWasm, type InitInput } from '@resvg/resvg-wasm';
import inter400 from './assets/inter-400.ttf';
import inter700 from './assets/inter-700.ttf';
import resvgModule from '@resvg/resvg-wasm/index_bg.wasm';

let wasmReady: Promise<void> | null = null;

/** Initialise resvg once per isolate. Workers passes the compiled module; Node tests pass the bytes. */
export function ensureResvg(input: unknown = resvgModule): Promise<void> {
  if (!wasmReady) wasmReady = initWasm(input as InitInput);
  return wasmReady;
}

export function svgToPng(svg: string, width: number): Uint8Array {
  const resvg = new Resvg(svg, {
    fitTo: { mode: 'width', value: width },
    font: {
      loadSystemFonts: false,
      fontBuffers: [new Uint8Array(inter400), new Uint8Array(inter700)],
      defaultFontFamily: 'Inter',
      sansSerifFamily: 'Inter',
    },
  });
  return resvg.render().asPng();
}

export async function renderPng(svg: string, width: number): Promise<Uint8Array> {
  await ensureResvg();
  return svgToPng(svg, width);
}
