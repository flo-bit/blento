/**
 * `wrangler d1 execute --json` output of `SELECT value FROM _contrail_meta WHERE key =
 * 'alluvium_bootstrap'`: true when it holds a complete Alluvium load (deploy-check.ts).
 */
export function bootstrapComplete(stdout: string): boolean {
	try {
		const [first] = JSON.parse(stdout.slice(stdout.search(/^\[/m))) as {
			results?: { value?: string }[];
		}[];
		const value = first?.results?.[0]?.value;
		return Boolean(value) && (JSON.parse(value!) as { phase?: string }).phase === 'complete';
	} catch {
		return false;
	}
}
