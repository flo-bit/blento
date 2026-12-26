import { fileURLToPath } from 'node:url';
import { createIngestEvent, ingestRecords } from '@atmo-dev/contrail';
import { createSqliteDatabase } from '@atmo-dev/contrail/sqlite';
import type { D1Database } from '@cloudflare/workers-types';
import { build, type Rolldown } from 'vite';
import { expect, test } from 'vitest';
import { contrail } from '#lib/contrail/index.ts';
import { loadAdditionalData } from '#lib/atmo/profile.server.ts';
import type { Item } from '#lib/types.ts';

const DID = 'did:plc:aaaaaaaaaaaaaaaaaaaaaaaa';
const CID = 'bafyreie5737gdxlw5i64vzichcalba3z2v5n6icifvx5xytvske7mr3hpm';
const file = fileURLToPath(new URL('./index.ts', import.meta.url));

/** What the card's own file imports in a production build, statically or on demand. */
async function imports(ssr: boolean) {
	const result = (await build({
		configFile: false,
		logLevel: 'silent',
		plugins: [
			{
				name: 'only-this-file',
				enforce: 'pre',
				resolveId: (id, importer) => (importer ? { id, external: true } : undefined)
			}
		],
		build: {
			write: false,
			ssr,
			rolldownOptions: { input: file, preserveEntrySignatures: 'strict' }
		}
	})) as Rolldown.RolldownOutput;
	const [chunk] = result.output;
	return [...chunk.imports, ...chunk.dynamicImports];
}

test('the index is part of the server build only', async () => {
	expect(await imports(true)).toContain('#lib/contrail/index.ts');
	const client = await imports(false);
	expect(client).toContain('#lib/atproto/methods.ts');
	expect(client).not.toContain('#lib/contrail/index.ts');
}, 30_000);

test('the server still reads the recently updated sites from the index', async () => {
	const db = createSqliteDatabase(':memory:');
	await contrail.init(db);
	await db
		.prepare('INSERT INTO identities (did, handle, pds, resolved_at) VALUES (?, ?, ?, ?)')
		.bind(DID, 'site.test', 'https://pds.example.com', Date.now())
		.run();
	const event = (collection: string, rkey: string, value: Record<string, unknown>) =>
		createIngestEvent({
			did: DID,
			collection,
			rkey,
			operation: 'create',
			cid: CID,
			value: { $type: collection, ...value },
			timeUs: Date.now() * 1000
		});
	await ingestRecords(
		db,
		[
			event('app.blento.card', 'one', { cardType: 'text', cardData: {} }),
			event('app.blento.page', 'blento.self', { name: 'My site', url: 'https://site.test' })
		],
		contrail.config
	);
	const load = (platform?: App.Platform) =>
		loadAdditionalData([{ cardType: 'updatedBlentos', cardData: {} } as Item], {
			did: DID,
			handle: 'site.test',
			platform
		});
	const platform = { env: { DB: db as unknown as D1Database } } as App.Platform;
	expect(await load(platform)).toEqual({
		updatedBlentos: [
			{
				did: DID,
				handle: 'site.test',
				hasBlento: true,
				displayName: 'My site',
				url: 'https://site.test'
			}
		]
	});
	expect(await load()).toEqual({ updatedBlentos: [] });
});
