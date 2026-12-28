import { isRecordKey } from '@atcute/lexicons/syntax';

type Row = { uri: string; value: unknown };
function own(row: Row, did: string, collection: string) {
	const prefix = `at://${did}/${collection}/`;
	const key = row.uri.slice(prefix.length);
	const value = row.value as Record<string, unknown> | undefined;
	return row.uri.startsWith(prefix) && isRecordKey(key) && value?.$type === collection
		? { key, value }
		: undefined;
}

export function collectionChoices(did: string, rows: Row[]) {
	return rows.flatMap((row) => {
		const entry = own(row, did, 'network.cosmik.collection');
		const name = entry?.value.name;
		return entry && typeof name === 'string' && name.trim()
			? [{ name: name.trim(), key: entry.key }]
			: [];
	});
}

// One shared page of the author's documents, not a request per publication. Only positive
// matches are suggestions. An incomplete read with no matches is not a known empty list.
export function blogs(did: string, publications: Row[], documents: Row[], partial: boolean) {
	const sites = new Set<string>();
	for (const row of documents) {
		const doc = own(row, did, 'site.standard.document')?.value;
		if (typeof doc?.site === 'string' && typeof doc.title === 'string' && doc.title.trim())
			sites.add(doc.site);
	}
	const matches = publications.flatMap((row) => {
		const pub = own(row, did, 'site.standard.publication')?.value;
		if (!pub || !sites.has(row.uri)) return [];
		return [
			{
				uri: row.uri,
				name: typeof pub.name === 'string' && pub.name.trim() ? pub.name : 'Untitled publication',
				...(typeof pub.url === 'string' ? { url: pub.url } : {})
			}
		];
	});
	if (partial && !matches.length) throw Error('Incomplete publication lookup');
	return matches;
}
