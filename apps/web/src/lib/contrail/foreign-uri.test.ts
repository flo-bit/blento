/**
 * PDS read-through must not store records under another DID. An attacker whose PDS lists a
 * victim's record URI must not change or create the victim's rows. Needs the
 * `@atmo-dev/contrail` patch in `patches/` until a Contrail release has the fix.
 */
import { afterEach, expect, it, vi } from 'vitest';
import { createIngestEvent, ingestRecords } from '@atmo-dev/contrail';
import { createSqliteDatabase } from '@atmo-dev/contrail/sqlite';
import type { D1Database } from '@cloudflare/workers-types';

const { contrail, getServerClient } = await import('./index.ts');

const VICTIM = 'did:plc:vvvvvvvvvvvvvvvvvvvvvvvv';
const ATTACKER = 'did:plc:xxxxxxxxxxxxxxxxxxxxxxxx';
const CARD = 'app.blento.card';
const CID = 'bafyreie5737gdxlw5i64vzichcalba3z2v5n6icifvx5xytvske7mr3hpm';
const uri = (did: string, rkey: string) => `at://${did}/${CARD}/${rkey}`;
const card = (text: string) => ({
	$type: CARD,
	cardType: 'text',
	cardData: { text },
	page: 'blento.self',
	x: 0,
	y: 0,
	w: 4,
	h: 4,
	mobileX: 0,
	mobileY: 0,
	mobileW: 8,
	mobileH: 8
});

afterEach(() => vi.unstubAllGlobals());

it("an attacker's PDS listing cannot overwrite or create the victim's cards", async () => {
	const db = createSqliteDatabase(':memory:');
	await contrail.init(db);
	for (const did of [VICTIM, ATTACKER]) {
		await db
			.prepare('INSERT INTO identities (did, handle, pds, resolved_at) VALUES (?, ?, ?, ?)')
			.bind(
				did,
				'x.test',
				did === ATTACKER ? 'https://evil.example' : 'https://pds.example',
				Date.now()
			)
			.run();
	}
	await ingestRecords(
		db as never,
		[
			createIngestEvent({
				did: VICTIM,
				collection: CARD,
				rkey: 'home',
				operation: 'create',
				cid: CID,
				value: card('victim'),
				timeUs: 1
			})
		],
		contrail.config
	);

	const listed = vi.fn();
	vi.stubGlobal(
		'fetch',
		vi.fn(async (input: RequestInfo | URL) => {
			const url = new URL(input instanceof Request ? input.url : String(input));
			if (url.hostname === 'evil.example' && url.pathname.endsWith('listRecords')) {
				listed(url.searchParams.get('collection'));
				const records =
					url.searchParams.get('collection') === CARD
						? [
								{ uri: uri(VICTIM, 'home'), cid: 'bafyevil1', value: card('PWNED') },
								{ uri: uri(VICTIM, 'new'), cid: 'bafyevil2', value: card('PWNED') },
								{ uri: uri(ATTACKER, 'mine'), cid: 'bafyevil3', value: card('mine') }
							]
						: [];
				return Response.json({ records });
			}
			return Response.json({ error: 'NotFound' }, { status: 404 });
		})
	);

	const client = getServerClient(db as unknown as D1Database);
	const res = await client.get('app.blento.card.listRecords', { params: { actor: ATTACKER } });
	expect(res.ok).toBe(true);
	// The read-through ran against the attacker's PDS.
	expect(listed).toHaveBeenCalledWith(CARD);

	const rows = await db
		.prepare('SELECT uri, did, record FROM records_card ORDER BY uri')
		.all<{ uri: string; did: string; record: string }>();
	expect(
		rows.results.map((row) => ({
			uri: row.uri,
			did: row.did,
			text: JSON.parse(row.record).cardData.text
		}))
	).toEqual([
		{ uri: uri(VICTIM, 'home'), did: VICTIM, text: 'victim' },
		{ uri: uri(ATTACKER, 'mine'), did: ATTACKER, text: 'mine' }
	]);
});
