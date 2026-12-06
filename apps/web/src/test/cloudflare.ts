// Stand-in for the `cloudflare:workers` module in Vitest: no bindings unless a test sets them.
export const env: Record<string, unknown> = {};
export function waitUntil(_promise: Promise<unknown>): void {}
