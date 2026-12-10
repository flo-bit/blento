import type { ContrailConfig } from '@atmo-dev/contrail';
import { validateRecord } from '@atmo-dev/kit/page';

/**
 * Only records that `@atmo-dev/kit/page` accepts are stored (Lexicon and the rules a Lexicon cannot
 * express). A record that fails is dropped on every ingest path (Jetstream, PDS backfill, Alluvium,
 * `notify`), and a stored version it replaces is removed: what the index holds renders.
 */
const validAtmo = (record: Record<string, unknown>) =>
	validateRecord(record).length === 0 && !inFuture(record.updatedAt);

/**
 * `updatedAt` more than a day ahead: refused, or it would head the public listing by `updatedAt`
 * (`app.blento.atmoSite.listRecords?sort=updatedAt`) for ever. A day covers clocks that are off.
 */
const inFuture = (value: unknown) =>
	typeof value === 'string' && Date.parse(value) > Date.now() + 86_400_000;

export const config: ContrailConfig = {
	namespace: 'app.blento',
	collections: {
		node: {
			collection: 'app.blento.node',
			queryable: {
				page: {},
				type: {}
			}
		},
		card: {
			collection: 'app.blento.card',
			queryable: {
				page: {},
				cardType: {}
			}
		},
		page: {
			collection: 'app.blento.page'
		},
		section: {
			collection: 'app.blento.section',
			queryable: {
				page: {},
				sectionType: {}
			}
		},
		// page.atmo (docs/phase-2.md, PR 4). `atmoSite` lists sites newest first by `updatedAt`
		// (`app.blento.atmoSite.listRecords?sort=updatedAt`); `atmoPage` lists the pages of one site.
		// The short names name the tables and XRPC methods: never rename them on a live index.
		atmoSite: {
			collection: 'page.atmo.site',
			timeField: 'updatedAt',
			queryable: { updatedAt: { type: 'range' } },
			recordFilter: validAtmo
		},
		atmoPage: {
			collection: 'page.atmo.page',
			timeField: 'updatedAt',
			queryable: { site: {} },
			recordFilter: validAtmo
		}
	},
	profiles: [
		'app.bsky.actor.profile',
		{ collection: 'site.standard.publication', rkey: 'blento.self' }, // legacy
		{ collection: 'app.blento.page', rkey: 'blento.self' },
		{ collection: 'app.nearhorizon.actor.pronouns', rkey: 'self' }
	]
};
