// The parts of the Worker runtime module that Blento uses (see src/lib/server/platform.ts).
declare module 'cloudflare:workers' {
	export const env: Record<string, unknown>;
	export function waitUntil(promise: Promise<unknown>): void;
}
