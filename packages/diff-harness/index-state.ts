/**
 * The JSON a `wrangler … --json` (or `kv key list`) command printed, after any warnings Wrangler
 * puts first; undefined when there is none.
 */
export function jsonOutput<T>(stdout: string): T | undefined {
	const start = stdout.search(/^\[/m);
	if (start < 0) return undefined;
	try {
		return JSON.parse(stdout.slice(start)) as T;
	} catch {
		return undefined;
	}
}

/**
 * `wrangler d1 execute --json` output of `SELECT value FROM _contrail_meta WHERE key =
 * 'alluvium_bootstrap'`: true when it holds a complete Alluvium load (deploy-check.ts).
 */
export function bootstrapComplete(stdout: string): boolean {
	const value = jsonOutput<{ results?: { value?: string }[] }[]>(stdout)?.[0]?.results?.[0]?.value;
	try {
		return Boolean(value) && (JSON.parse(value!) as { phase?: string }).phase === 'complete';
	} catch {
		return false;
	}
}
