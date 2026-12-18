// The parts of the Worker runtime module that Blento uses (see src/lib/server/platform.ts).
declare module 'cloudflare:workers' {
	export const env: Record<string, unknown>;
	export function waitUntil(promise: Promise<unknown>): void;
}

// A WASM module import: Worker builds keep it as a WASM module (src/lib/og/wasm.workerd.ts).
declare module '*.wasm?module' {
	const module: WebAssembly.Module;
	export default module;
}
