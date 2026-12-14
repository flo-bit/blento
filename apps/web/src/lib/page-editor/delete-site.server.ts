import type { Client } from '@atcute/client';
import type { Did } from '@atcute/lexicons';
import { isCid, isRecordKey, isTid } from '@atcute/lexicons/syntax';
import { error } from '@sveltejs/kit';

const SITE = 'page.atmo.site';
const PAGE = 'page.atmo.page';
const PUBLICATION = 'site.standard.publication';
// Exactly the fallback inputs of legacyRecords() in atmo/view.server.ts. The old home
// publication alone is enough for migrate() to recreate the site. No account settings.
const collections = [
	SITE,
	PAGE,
	PUBLICATION,
	'app.blento.page',
	'app.blento.card',
	'app.blento.section',
	'app.blento.node'
] as const;
type Collection = (typeof collections)[number];
const limit = 25;
const maxWrites = 200;

function incomplete(): never {
	error(502, 'Could not verify all website records. Please try again.');
}

function tooLarge(): never {
	error(413, 'This website is too large to delete safely in one step.');
}

export function changed(): never {
	error(409, 'Your account changed. Review the website again before deleting it.');
}

async function head(client: Client, did: Did) {
	const response = await client
		.get('com.atproto.sync.getLatestCommit', { params: { did } })
		.catch(incomplete);
	if (!response.ok || !isCid(response.data?.cid) || !isTid(response.data.rev)) incomplete();
	return response.data.cid;
}

function list(client: Client, did: Did, collection: Collection, cursor?: string) {
	return client
		.get('com.atproto.repo.listRecords', {
			params: { repo: did, collection, limit, cursor }
		})
		.catch(incomplete);
}

/** Read directly from the signed-in PDS, bounded even when unrelated records fill the lists.
 * Never return a partial plan or depend on a cached absence, an index or a domain mapping. */
export async function deletionPlan(client: Client, did: Did) {
	const commit = await head(client, did);
	const siteUri = `at://${did}/${SITE}/self`;
	const writes: {
		$type: 'com.atproto.repo.applyWrites#delete';
		collection: Collection;
		rkey: string;
	}[] = [];
	const targets: string[] = [];
	const seen = new Set<string>();
	const pages = new Set<string>();
	const otherHomes = new Set<string>();
	let home: string | undefined;
	let remainingReads = 32;

	for (const collection of collections) {
		const prefix = `at://${did}/${collection}/`;
		const cursors = new Set<string>();
		let cursor: string | undefined;
		do {
			if (--remainingReads < 0) tooLarge();
			const response = await list(client, did, collection, cursor);
			if (
				!response.ok ||
				!Array.isArray(response.data?.records) ||
				response.data.records.length > limit
			)
				incomplete();
			const { records } = response.data;
			cursor = response.data.cursor;
			if (cursor !== undefined) {
				if (
					typeof cursor !== 'string' ||
					!cursor ||
					cursor.length > 2048 ||
					cursors.has(cursor) ||
					!records.length
				)
					incomplete();
				cursors.add(cursor);
			}
			for (const record of records) {
				if (
					typeof record?.uri !== 'string' ||
					!record.uri.startsWith(prefix) ||
					!isCid(record.cid) ||
					seen.has(record.uri)
				)
					incomplete();
				seen.add(record.uri);
				const rkey = record.uri.slice(prefix.length);
				const value = record.value as Record<string, unknown>;
				if (!isRecordKey(rkey) || value?.$type !== collection) incomplete();
				if (collection === SITE) {
					if (typeof value.home !== 'string') incomplete();
					if (rkey !== 'self') {
						otherHomes.add(value.home);
						continue;
					}
					home = value.home;
				} else if (collection === PAGE) {
					if (typeof value.site !== 'string' || !value.site) incomplete();
					if (value.site !== siteUri) continue;
					if (otherHomes.has(record.uri)) incomplete();
					pages.add(record.uri);
				} else {
					if (collection === PUBLICATION && rkey !== 'blento.self') continue;
					// Legacy Blento is single-site. Do not guess if another owner is specified.
					if (value.site !== undefined && value.site !== siteUri) incomplete();
				}
				if (writes.length >= maxWrites) tooLarge();
				writes.push({ $type: 'com.atproto.repo.applyWrites#delete', collection, rkey });
				targets.push(`${record.uri} ${record.cid}`);
			}
		} while (cursor !== undefined);
	}
	if (home !== undefined && !pages.has(home)) incomplete();
	if ((await head(client, did)) !== commit) changed();

	// Bind confirmation to the account, repo head AND the exact result of the scan. Even
	// two inconsistent reads of the same commit must never change the confirmed targets.
	const bytes = new TextEncoder().encode(JSON.stringify([did, commit, targets.sort()]));
	const hash = new Uint8Array(await crypto.subtle.digest('SHA-256', bytes));
	const revision = Array.from(hash, (byte) => byte.toString(16).padStart(2, '0')).join('');
	const hasSite = home !== undefined;
	const total = writes.length;
	const legacyRecords = total - pages.size - Number(hasSite);
	return {
		commit,
		writes,
		summary: { did, revision, pages: pages.size, hasSite, legacyRecords, total }
	};
}
