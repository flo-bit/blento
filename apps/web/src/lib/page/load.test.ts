/**
 * `page-load`'s read-path checks (spec §2.7, §3.5) with a fake repository and a fake index:
 * cross-DID records are dropped (the #386 B1 case, `xdid.server.test.ts` keeps the Contrail
 * variant), pages over the budget or depth limit become one fallback, and a repository without
 * `site/self` is legacy or nothing.
 */
import { describe, expect, it } from 'vitest';
import {
	PAGE_BUDGET,
	type Dep,
	type DepStatus,
	type IndexReader,
	type RepoRecord
} from '@atmo-dev/kit/page';
import { checkedPage, depth, loadSite, MAX_DEPTH, PAGE, SITE, TOO_LARGE } from './load.ts';

const VICTIM = 'did:plc:vvvvvvvvvvvvvvvvvvvvvvvv';
const ATTACKER = 'did:plc:xxxxxxxxxxxxxxxxxxxxxxxx';
const CID = 'bafyreie5737gdxlw5i64vzichcalba3z2v5n6icifvx5xytvske7mr3hpm';
const u = (did: string, collection: string, rkey: string) => `at://${did}/${collection}/${rkey}`;

type Value = Record<string, unknown>;
const site = (did: string, home = '3home', extra: Value = {}) => ({
	$type: SITE,
	home: u(did, PAGE, home),
	...extra
});
const page = (did: string, text: string, extra: Value = {}) => ({
	$type: PAGE,
	site: u(did, SITE, 'self'),
	path: '/',
	sections: [{ id: 'a', kind: 'leaf', content: { $type: 'page.atmo.content#text', text } }],
	...extra
});
const record = (uri: string, value: unknown): RepoRecord => ({ uri, cid: CID, value });

/** A repository: records by URI. `listRecords` returns whatever is under `lists[collection]`. */
function fakeRepo(records: RepoRecord[], lists: Record<string, RepoRecord[]> = {}) {
	const calls: string[] = [];
	return {
		calls,
		repo: {
			async getRecord(did: string, collection: string, rkey: string) {
				calls.push(`get ${collection} ${rkey}`);
				return records.find((entry) => entry.uri === u(did, collection, rkey)) ?? null;
			},
			async listRecords(did: string, collection: string, opts?: { limit?: number }) {
				calls.push(`list ${collection}${opts?.limit ? ` ${opts.limit}` : ''}`);
				return (
					lists[collection] ??
					records.filter((entry) => entry.uri.startsWith(`at://${did}/${collection}/`))
				).slice(0, opts?.limit ?? Infinity);
			}
		}
	};
}

/** An index that answers with `records` for every DID. */
const fakeIndex = (records: Record<string, RepoRecord[]>, complete = true): IndexReader => ({
	async listRecords(_did, collection) {
		return { records: records[collection] ?? [], complete };
	}
});

function recorder() {
	const list: string[] = [];
	return {
		list,
		add: (dep: Dep, status: DepStatus) =>
			list.push(
				`${dep.kind === 'records' ? `${dep.collection}${dep.rkey ? ` ${dep.rkey}` : ''}` : dep.kind} ${status}`
			)
	};
}

const texts = (loaded: Awaited<ReturnType<typeof loadSite>>) =>
	loaded.kind === 'site'
		? loaded.pages.map(
				(entry) => (entry.value.sections as { content?: { text?: string } }[])[0].content?.text
			)
		: loaded.kind;

describe('cross-DID records are dropped', () => {
	it('from the index: another DID listed under the victim', async () => {
		const index = fakeIndex({
			[SITE]: [record(u(ATTACKER, SITE, 'self'), site(VICTIM))],
			[PAGE]: [
				record(u(VICTIM, PAGE, '3home'), page(VICTIM, 'victim')),
				record(u(ATTACKER, PAGE, '3home'), page(VICTIM, 'PWNED'))
			]
		});
		const { repo } = fakeRepo([]);
		// The attacker's site record does not count as the victim's: the site has none.
		expect(await loadSite({ repo, index }, { did: VICTIM, path: '/' })).toEqual({ kind: 'none' });

		const withSite = fakeIndex({
			[SITE]: [record(u(VICTIM, SITE, 'self'), site(VICTIM))],
			[PAGE]: [
				record(u(VICTIM, PAGE, '3home'), page(VICTIM, 'victim')),
				record(u(ATTACKER, PAGE, '3home'), page(VICTIM, 'PWNED'))
			]
		});
		expect(texts(await loadSite({ repo, index: withSite }, { did: VICTIM, path: '/' }))).toEqual([
			'victim'
		]);
	});

	it('from the repository: a PDS that lists another DID’s records', async () => {
		const { repo } = fakeRepo(
			[
				record(
					u(VICTIM, SITE, 'self'),
					site(VICTIM, '3home', { navigation: [{ label: 'x', uri: 'https://x.example' }] })
				)
			],
			{
				[PAGE]: [
					record(u(VICTIM, PAGE, '3home'), page(VICTIM, 'victim')),
					record(u(ATTACKER, PAGE, '3aaaa'), page(VICTIM, 'PWNED')),
					// A page of another site of this repository.
					record(u(VICTIM, PAGE, '3bbbb'), {
						...page(VICTIM, 'elsewhere'),
						site: u(ATTACKER, SITE, 'self')
					})
				]
			}
		);
		expect(texts(await loadSite({ repo }, { did: VICTIM, path: '/' }))).toEqual(['victim']);
	});

	it('a legacy probe answered with another DID’s records is not legacy', async () => {
		const { repo } = fakeRepo([], {
			'app.blento.page': [record(u(ATTACKER, 'app.blento.page', 'blento.self'), {})]
		});
		expect(await loadSite({ repo }, { did: VICTIM, path: '/' })).toEqual({ kind: 'none' });
	});
});

describe('budget and depth on read', () => {
	const big = 'x'.repeat(PAGE_BUDGET.bytes);
	const nested = (levels: number): Value => {
		let node: Value = {
			id: 'n0',
			kind: 'leaf',
			content: { $type: 'page.atmo.content#text', text: 'deep' }
		};
		for (let i = 1; i < levels; i++) node = { id: `n${i}`, kind: 'container', children: [node] };
		return node;
	};

	it('measures depth', () => {
		expect(depth([])).toBe(0);
		expect(depth([nested(1)])).toBe(1);
		expect(depth([nested(3), nested(1)])).toBe(3);
	});

	it('a page within the limits is kept as it is', () => {
		const value = { ...page(VICTIM, 'ok'), sections: [nested(MAX_DEPTH)] };
		expect(checkedPage(value)).toBe(value);
	});

	it('a page over the byte budget, the node budget or the depth limit shows only the fallback', () => {
		const many = Array.from({ length: PAGE_BUDGET.nodes + 1 }, (_, i) => ({
			id: `n${i}`,
			kind: 'leaf'
		}));
		for (const sections of [
			[{ id: 'a', kind: 'leaf', content: { $type: 'page.atmo.content#text', text: big } }],
			many,
			[nested(MAX_DEPTH + 1)]
		]) {
			const value = { ...page(VICTIM, 'x', { title: 'Big' }), sections };
			expect(checkedPage(value)).toEqual({ ...value, sections: [TOO_LARGE] });
		}
	});

	it('malformed sections never throw', () => {
		for (const sections of ['x', { a: 1 }, undefined]) {
			const value = { ...page(VICTIM, 'x'), sections };
			expect(checkedPage(value as never)).toBe(value);
		}
		const value = { ...page(VICTIM, 'x'), sections: [null] };
		expect(checkedPage(value)).toEqual({ ...value, sections: [TOO_LARGE] });
		const deep = { ...page(VICTIM, 'x'), sections: [nested(5000)] };
		expect(depth(deep.sections)).toBe(MAX_DEPTH + 1);
		expect(checkedPage(deep)).toEqual({ ...deep, sections: [TOO_LARGE] });
	});

	it('one malformed page does not hide the others', async () => {
		const { repo } = fakeRepo([
			record(
				u(VICTIM, SITE, 'self'),
				site(VICTIM, '3home', { navigation: [{ label: 'x', uri: 'https://x.example' }] })
			),
			record(u(VICTIM, PAGE, '3home'), page(VICTIM, 'home')),
			record(u(VICTIM, PAGE, '3null'), { ...page(VICTIM, 'x', { path: '/a' }), sections: [null] }),
			record(u(VICTIM, PAGE, '3str'), { ...page(VICTIM, 'x', { path: '/b' }), sections: 'x' })
		]);
		const loaded = await loadSite({ repo }, { did: VICTIM, path: '/' });
		expect(loaded.kind === 'site' && loaded.pages.map((entry) => entry.uri)).toEqual([
			u(VICTIM, PAGE, '3home'),
			u(VICTIM, PAGE, '3null'),
			u(VICTIM, PAGE, '3str')
		]);
	});

	it('loadSite checks every page it returns', async () => {
		const { repo } = fakeRepo([
			record(u(VICTIM, SITE, 'self'), site(VICTIM)),
			record(u(VICTIM, PAGE, '3home'), { ...page(VICTIM, 'x'), sections: [nested(MAX_DEPTH + 1)] })
		]);
		const loaded = await loadSite({ repo }, { did: VICTIM, path: '/' });
		expect(loaded.kind === 'site' && loaded.pages[0].value.sections).toEqual([TOO_LARGE]);
	});
});

describe('loadSite', () => {
	it('reads site/self and the home page only for `/` without navigation', async () => {
		const { repo, calls } = fakeRepo([
			record(u(VICTIM, SITE, 'self'), site(VICTIM)),
			record(u(VICTIM, PAGE, '3home'), page(VICTIM, 'home'))
		]);
		const deps = recorder();
		const loaded = await loadSite({ repo }, { did: VICTIM, path: '/', deps });
		expect(texts(loaded)).toEqual(['home']);
		expect(loaded.kind === 'site' && loaded.complete).toBe(false);
		expect(calls).toEqual([`get ${SITE} self`, `get ${PAGE} 3home`]);
		expect(deps.list).toEqual([`${SITE} self ok`, `${PAGE} 3home ok`]);
	});

	it('lists every page, sorted by record key, for another path', async () => {
		const { repo, calls } = fakeRepo([
			record(u(VICTIM, SITE, 'self'), site(VICTIM)),
			record(u(VICTIM, PAGE, '3zzzz'), page(VICTIM, 'about', { path: '/about' })),
			record(u(VICTIM, PAGE, '3home'), page(VICTIM, 'home'))
		]);
		const loaded = await loadSite({ repo }, { did: VICTIM, path: '/about' });
		expect(texts(loaded)).toEqual(['home', 'about']);
		expect(calls).toEqual([`get ${SITE} self`, `list ${PAGE}`]);
	});

	it('takes the index only when both answers are complete', async () => {
		const { repo, calls } = fakeRepo([
			record(u(VICTIM, SITE, 'self'), site(VICTIM)),
			record(u(VICTIM, PAGE, '3home'), page(VICTIM, 'from the PDS'))
		]);
		const indexed = {
			[SITE]: [record(u(VICTIM, SITE, 'self'), site(VICTIM))],
			[PAGE]: [record(u(VICTIM, PAGE, '3home'), page(VICTIM, 'from the index'))]
		};
		const deps = recorder();
		expect(
			texts(await loadSite({ repo, index: fakeIndex(indexed) }, { did: VICTIM, path: '/', deps }))
		).toEqual(['from the index']);
		expect(calls).toEqual([]);
		expect(deps.list).toEqual([`${SITE} ok`, `${PAGE} ok`]);
		expect(
			texts(await loadSite({ repo, index: fakeIndex(indexed, false) }, { did: VICTIM, path: '/' }))
		).toEqual(['from the PDS']);
	});

	it('a failed read is recorded as unavailable', async () => {
		const deps = recorder();
		const repo = {
			getRecord: async () => {
				throw new Error('down');
			},
			listRecords: async () => {
				throw new Error('down');
			}
		};
		expect(await loadSite({ repo }, { did: VICTIM, path: '/', deps })).toEqual({ kind: 'none' });
		expect(deps.list).toEqual([`${SITE} self unavailable`, 'app.blento.page unavailable']);
	});

	it('without site/self: legacy when the repository has app.blento records, else none', async () => {
		const legacy = fakeRepo([record(u(VICTIM, 'app.blento.page', 'blento.self'), {})]);
		expect(await loadSite({ repo: legacy.repo }, { did: VICTIM, path: '/' })).toEqual({
			kind: 'legacy'
		});
		expect(legacy.calls).toEqual([`get ${SITE} self`, 'list app.blento.page 1']);
		const empty = fakeRepo([]);
		expect(await loadSite({ repo: empty.repo }, { did: VICTIM, path: '/' })).toEqual({
			kind: 'none'
		});
		// A host that converts legacy sites itself skips the probe.
		const host = fakeRepo([]);
		expect(await loadSite({ repo: host.repo, legacy: true }, { did: VICTIM, path: '/' })).toEqual({
			kind: 'legacy'
		});
		expect(host.calls).toEqual([`get ${SITE} self`]);
	});
});
