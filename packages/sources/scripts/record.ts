/**
 * Records the live responses the tests replay: `pnpm record [name …]`.
 * Read-only, unauthenticated, public data.
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { resolveNode, resolveSource } from '../src/index.ts';
import { OWNER, scenarios, type Scenario } from '../test/scenarios.ts';
import type { Recorded } from '../test/replay.ts';

const dir = new URL('../test/recordings/', import.meta.url);
mkdirSync(dir, { recursive: true });
const wanted = process.argv.slice(2);

for (const [name, scenario] of Object.entries(scenarios) as [string, Scenario][]) {
	if (wanted.length && !wanted.includes(name)) continue;
	const recorded: Recorded[] = [];
	const ctx = {
		ownerDid: OWNER,
		...scenario.ctx,
		fetch: (async (input: RequestInfo | URL, init?: RequestInit) => {
			const response = await fetch(input, init);
			const body = await response
				.clone()
				.json()
				.catch(() => null);
			recorded.push({ url: String(input), status: response.status, body });
			return response;
		}) as typeof fetch
	};
	const result = scenario.node
		? await resolveNode(scenario.node as never, ctx)
		: await resolveSource(scenario.source, ctx);
	if (name === 'feedPages' && 'cursor' in result && result.cursor) {
		await resolveSource(scenario.source, ctx, { cursor: result.cursor, endpoint: result.endpoint });
	}
	const status =
		'status' in result
			? result.status
			: [
					...Object.values(result.inputs).map((input) => input.status),
					result.generated?.status,
					result.record?.status
				]
					.filter(Boolean)
					.join(',');
	console.log(`${name}: ${status}, ${recorded.length} responses`);
	writeFileSync(new URL(`${name}.json`, dir), JSON.stringify(recorded, null, '\t') + '\n');
}
