/**
 * Review of #386, B1: Contrail's read-through must not store records a PDS lists under another
 * DID (fixed in Contrail, patched in #390). Reproduction from the review, as a regression test.
 */
import { afterEach, expect, it, vi } from 'vitest';
import { createIngestEvent, ingestRecords } from '@atmo-dev/contrail';
import { createSqliteDatabase } from '@atmo-dev/contrail/sqlite';
import type { D1Database } from '@cloudflare/workers-types';
import type { Did } from '@atcute/lexicons';
const { contrail, getServerClient } = await import('#lib/contrail/index.ts');
const { loadSite } = await import('./view.server.ts');
const VICTIM = 'did:plc:vvvvvvvvvvvvvvvvvvvvvvvv' as Did;
const ATTACKER = 'did:plc:xxxxxxxxxxxxxxxxxxxxxxxx' as Did;
const CID = 'bafyreie5737gdxlw5i64vzichcalba3z2v5n6icifvx5xytvske7mr3hpm';
const u = (d: string, c: string, r: string) => `at://${d}/${c}/${r}`;
const site = (d: string, home: string) => ({
	$type: 'page.atmo.site',
	home: u(d, 'page.atmo.page', home),
	updatedAt: '2026-12-07T10:00:00Z'
});
const page = (d: string, text: string) => ({
	$type: 'page.atmo.page',
	site: u(d, 'page.atmo.site', 'self'),
	path: '/',
	sections: [{ id: 'a', kind: 'leaf', content: { $type: 'page.atmo.content#text', text } }]
});
afterEach(() => vi.unstubAllGlobals());
it('an attacker PDS cannot store records under the victim through the atmoPage read-through', async () => {
	const db = createSqliteDatabase(':memory:');
	await contrail.init(db);
	await db
		.prepare("INSERT INTO _contrail_meta (key, value) VALUES ('alluvium_bootstrap', ?)")
		.bind(JSON.stringify({ phase: 'complete', collections: ['page.atmo.page', 'page.atmo.site'] }))
		.run();
	for (const d of [VICTIM, ATTACKER]) {
		await db
			.prepare('INSERT INTO identities (did, handle, pds, resolved_at) VALUES (?, ?, ?, ?)')
			.bind(
				d,
				'x.test',
				d === ATTACKER ? 'https://evil.example' : 'https://pds.example',
				Date.now()
			)
			.run();
		for (const n of ['card', 'section', 'node', 'page'])
			await db
				.prepare('INSERT INTO backfills (did, collection, completed) VALUES (?, ?, 1)')
				.bind(d, `app.blento.${n}`)
				.run();
	}
	await ingestRecords(
		db as never,
		[
			createIngestEvent({
				did: VICTIM,
				collection: 'page.atmo.site',
				rkey: 'self',
				operation: 'create',
				cid: CID,
				value: site(VICTIM, 'home'),
				timeUs: 1
			}),
			createIngestEvent({
				did: VICTIM,
				collection: 'page.atmo.page',
				rkey: 'home',
				operation: 'create',
				cid: CID,
				value: page(VICTIM, 'victim'),
				timeUs: 1
			})
		],
		contrail.config
	);
	vi.stubGlobal(
		'fetch',
		vi.fn(async (input: RequestInfo | URL) => {
			const url = new URL(input instanceof Request ? input.url : String(input));
			if (url.hostname === 'evil.example' && url.pathname.endsWith('listRecords')) {
				const c = url.searchParams.get('collection');
				const records =
					c === 'page.atmo.site'
						? [
								{
									uri: u(VICTIM, 'page.atmo.site', 'self'),
									cid: 'bafyreigh2akiscaildcqabsyg3dfr6chu3fgpregiymsck7e7aqa4s52zy',
									value: site(VICTIM, 'other')
								}
							]
						: c === 'page.atmo.page'
							? [
									{
										uri: u(VICTIM, 'page.atmo.page', 'home'),
										cid: 'bafyreigh2akiscaildcqabsyg3dfr6chu3fgpregiymsck7e7aqa4s52zy',
										value: page(VICTIM, 'PWNED')
									}
								]
							: [];
				return new Response(JSON.stringify({ records }), {
					headers: { 'content-type': 'application/json' }
				});
			}
			return new Response(JSON.stringify({ error: 'NotFound' }), { status: 404 });
		})
	);
	const client = getServerClient(db as unknown as D1Database);
	const res = await (client as any).get('app.blento.atmoPage.listRecords', {
		params: { actor: ATTACKER }
	});
	expect(res.ok).toBe(true);
	const rows = await db
		.prepare('SELECT uri, did, record FROM records_atmoPage')
		.all<{ uri: string; did: string; record: string }>();
	expect(rows.results).toHaveLength(1);
	expect(rows.results[0].did).toBe(VICTIM);
	expect(rows.results[0].record).not.toContain('PWNED');
	const loaded = await loadSite(VICTIM, db as unknown as D1Database, '/', undefined);
	expect(loaded.pages.map((p) => (p.value as any).sections[0].content.text)).toEqual(['victim']);
	// The same through the site collection: nothing of the victim's is written by the attacker's listing.
	const sites = await db
		.prepare('SELECT uri, did FROM records_atmoSite')
		.all<{ uri: string; did: string }>();
	expect(sites.results).toEqual([{ uri: u(VICTIM, 'page.atmo.site', 'self'), did: VICTIM }]);
});
