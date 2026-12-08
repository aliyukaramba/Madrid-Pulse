// Bundled assets. Wrangler "rules" in wrangler.jsonc supply these at build time.
declare module '*.ttf' {
  const data: ArrayBuffer;
  export default data;
}
declare module '*.wasm' {
  const module: WebAssembly.Module;
  export default module;
}
