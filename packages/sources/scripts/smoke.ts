/**
 * Live smoke test: resolves every input, generated list and record reference of the four
 * `@atmo-dev/kit/page` fixtures. `pnpm smoke`
 *
 * Queries go to the real services. The fixture accounts do not exist, so their own records come
 * from the bundle (see `bundle-fetch.ts`).
 * Read-only and unauthenticated.
 */
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { resolveNode, type Diagnostic, type ResolveContext } from '../src/index.ts';
import { bundleFetch, type Bundle } from './bundle-fetch.ts';

const require = createRequire(import.meta.url);

interface Node {
	id: string;
	content?: { $type?: string; context?: { $type?: string } };
	inputs?: unknown[];
	generatedChildren?: unknown;
	children?: Node[];
}

const fixtures = ['bento', 'linktree', 'sections', 'multipage'];
let requests = 0;
const counted = (async (input: RequestInfo | URL, init?: RequestInit) => {
	requests++;
	return fetch(input, init);
}) as typeof fetch;

const rows: string[] = [];
const unexpected: string[] = [];
const describe = (diagnostics: Diagnostic[]) =>
	diagnostics.map((entry) => `${entry.code}: ${entry.message}`).join('; ');

function note(where: string, what: string, status: string, detail: string, problems: Diagnostic[]) {
	rows.push(`${status.padEnd(11)} ${where.padEnd(34)} ${what.padEnd(8)} ${detail}`);
	// A query for something that does not exist (the fixtures name invented accounts) is a correct
	// answer; anything else that is not `ok` fails the run.
	if (status !== 'ok' && !problems.every((entry) => entry.code === 'notFound')) {
		unexpected.push(`${where} ${what}: ${describe(problems)}`);
	}
}

for (const name of fixtures) {
	const bundle: Bundle = JSON.parse(
		readFileSync(require.resolve(`@atmo-dev/kit/page/fixtures/${name}/bundle.json`), 'utf8')
	);
	const pages = bundle.records.filter((record) => record.uri.includes('/page.atmo.page/'));
	const documents = bundle.records.filter((r) => r.uri.includes('/site.standard.document/'));
	// One context per fixture: its requests are shared across the fixture's pages.
	const base: ResolveContext = { ownerDid: bundle.did, fetch: bundleFetch(bundle, counted) };

	for (const page of pages) {
		const value = page.value as { path?: string; sections?: Node[] };
		// An item page is resolved for its first document.
		const ctx = value.path?.includes(':')
			? Object.assign(base, { routeParams: { rkey: documents[0]?.uri.split('/')[4] ?? '' } })
			: base;
		const visit = async (node: Node): Promise<void> => {
			const where = `${name} ${value.path ?? '?'} ${node.id}`;
			if (node.inputs || node.generatedChildren || node.content?.$type?.endsWith('#recordRef')) {
				const data = await resolveNode(node as never, ctx);
				for (const [input, result] of Object.entries(data.inputs)) {
					const detail =
						result.status === 'unavailable'
							? describe(result.diagnostics)
							: `${result.type}${result.validated ? '' : ' (not validated)'} from ${result.endpoint}`;
					note(where, `input ${input}`, result.status, detail, result.diagnostics);
				}
				if (data.generated) {
					const { status, items, view, diagnostics } = data.generated;
					const detail = `${items.length} items${view ? `, view ${view}` : ''} ${describe(diagnostics)}`;
					note(where, 'generated', status, detail, diagnostics);
				}
				if (data.record) {
					const { status, diagnostics } = data.record;
					const detail =
						data.record.status === 'unavailable'
							? describe(diagnostics)
							: `${data.record.data.uri} (${data.record.data.validation})`;
					note(where, 'record', status, detail, diagnostics);
				}
			}
			for (const child of node.children ?? []) await visit(child);
		};
		for (const section of value.sections ?? []) await visit(section);
	}
}

console.log(rows.join('\n'));
console.log(`\n${rows.length} results, ${requests} live requests`);
if (unexpected.length) {
	console.error(`\nUnexpected:\n${unexpected.join('\n')}`);
	process.exit(1);
}
