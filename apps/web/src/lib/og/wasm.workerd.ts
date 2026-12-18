// Worker builds only: the Cloudflare adapter keeps a `.wasm` import as a Worker WASM module.
// Node (dev, tests) reads the file instead (assets.server.ts).
import wasm from '@takumi-rs/wasm/takumi_wasm_bg.wasm?module';

export default wasm;
