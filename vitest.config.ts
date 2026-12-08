import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { defineConfig, type Plugin } from 'vitest/config';

// Lets tests import the .ttf fonts the way the Worker bundle does (as bytes).
const bundledFonts: Plugin = {
  name: 'bundled-fonts',
  enforce: 'pre',
  load(id) {
    if (!id.endsWith('.ttf')) return null;
    const b64 = readFileSync(id).toString('base64');
    return `export default Uint8Array.from(atob("${b64}"), (c) => c.charCodeAt(0)).buffer;`;
  },
};

export default defineConfig({
  plugins: [bundledFonts],
  resolve: {
    alias: [
      // The Worker bundles this WASM via a wrangler rule. Tests load the bytes themselves.
      { find: '@resvg/resvg-wasm/index_bg.wasm', replacement: resolve(__dirname, 'test/stubs/resvg-wasm.ts') },
    ],
  },
  test: {
    environment: 'node',
    include: ['test/**/*.test.ts'],
  },
});
