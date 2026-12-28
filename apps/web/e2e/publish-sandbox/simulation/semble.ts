// Only Semble's legacy loader imports these substitutes. Never resolve a pasted third party.
import { data, did, handle } from './session.ts';

export async function resolveHandle(input: { handle: string }) {
	return handle !== 'handle.invalid' && input.handle === handle ? did : undefined;
}
function rows(repo: string, collection: string) {
	if (
		repo !== did ||
		!['network.cosmik.collection', 'network.cosmik.collectionLink', 'network.cosmik.card'].includes(
			collection
		)
	)
		throw Error('Not in snapshot');
	const records = data!.records[collection];
	if (!records && data!.collections.includes(collection)) throw Error('Unavailable');
	return records ?? [];
}
export async function getRecord(input: { did: string; collection: string; rkey: string }) {
	const record = rows(input.did, input.collection).find(
		(row) => row.uri === `at://${did}/${input.collection}/${input.rkey}`
	);
	if (!record) return;
	// Partial joins can display known cards but cannot prove a collection is empty.
	const links = rows(input.did, 'network.cosmik.collectionLink').filter(
		(row) => (row.value.collection as { uri?: string })?.uri === record.uri
	);
	const cards = new Set(rows(input.did, 'network.cosmik.card').map((row) => row.uri));
	if (links.length && !links.some((row) => cards.has((row.value.card as { uri: string })?.uri)))
		return;
	if (
		!links.length &&
		data!.warnings.some((w) => w.startsWith('network.cosmik.collectionLink limited'))
	)
		return;
	return record;
}
export async function getClient(input: { did: string }) {
	return {
		async get(method: string, { params }: { params: { repo: string; collection: string } }) {
			if (method !== 'com.atproto.repo.listRecords' || input.did !== params.repo)
				throw Error('Unsupported read');
			return { ok: true, data: { records: rows(params.repo, params.collection) } };
		}
	};
}
