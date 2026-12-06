/**
 * Where records come from. A reader needs three calls: get one record, list one collection, and
 * turn a blob reference into a URL. `reads` counts record reads, to keep "two reads per page"
 * honest; identity resolution (handle → DID → PDS) is not a record read.
 */
export interface Entry {
	uri: string;
	value: any;
}

export interface Repo {
	did: string;
	handle?: string;
	reads: number;
	getRecord(uri: string): Promise<any | undefined>;
	listRecords(did: string, collection: string): Promise<Entry[]>;
	blobUrl(did: string, cid: string): string;
}

export const parseAtUri = (uri: string) => {
	const [did, collection, rkey] = uri.slice(5).split('/');
	return { did, collection, rkey };
};

/** A fixture bundle: every record is already in memory. */
export async function fixtureRepo(name: string): Promise<Repo> {
	const base = `../fixtures/${name}/`;
	const bundle = await (await fetch(`${base}bundle.json`)).json();
	const records: Entry[] = bundle.records;
	const repo: Repo = {
		did: bundle.did,
		handle: bundle.handle,
		reads: 0,
		async getRecord(uri) {
			repo.reads++;
			return records.find((record) => record.uri === uri)?.value;
		},
		async listRecords(did, collection) {
			repo.reads++;
			return records.filter((record) => record.uri.startsWith(`at://${did}/${collection}/`));
		},
		blobUrl: (did, cid) =>
			bundle.blobs?.[cid]
				? base + bundle.blobs[cid]
				: `${bundle.pds}/xrpc/com.atproto.sync.getBlob?did=${did}&cid=${cid}`
	};
	return repo;
}

export interface Services {
	/** Resolves handles when the handle's own domain does not answer. */
	resolver: string;
	plc: string;
}

const json = async (url: string) => {
	const response = await fetch(url);
	return response.ok ? response.json() : undefined;
};

/** A live account: public, unauthenticated reads straight from its PDS. */
export async function pdsRepo(actor: string, services: Services): Promise<Repo> {
	const did = actor.startsWith('did:')
		? actor
		: (
				await json(
					`${services.resolver}/xrpc/com.atproto.identity.resolveHandle?handle=${encodeURIComponent(actor)}`
				)
			)?.did;
	if (!did) throw new Error(`Could not resolve ${actor}`);

	const hosts = new Map<string, Promise<string>>();
	const pds = (target: string) => {
		if (!hosts.has(target)) {
			const url = target.startsWith('did:web:')
				? `https://${target.slice(8)}/.well-known/did.json`
				: `${services.plc}/${target}`;
			hosts.set(
				target,
				json(url).then((doc) => {
					const service = doc?.service?.find((entry: any) => entry.id === '#atproto_pds');
					if (!service) throw new Error(`No PDS found for ${target}`);
					return service.serviceEndpoint as string;
				})
			);
		}
		return hosts.get(target)!;
	};
	const home = await pds(did);

	const self: Repo = {
		did,
		handle: actor.startsWith('did:') ? undefined : actor,
		reads: 0,
		async getRecord(uri) {
			const { did: repo, collection, rkey } = parseAtUri(uri);
			self.reads++;
			const host = await pds(repo).catch(() => undefined);
			if (!host) return undefined;
			return (
				await json(
					`${host}/xrpc/com.atproto.repo.getRecord?repo=${repo}&collection=${collection}&rkey=${rkey}`
				)
			)?.value;
		},
		async listRecords(repo, collection) {
			self.reads++;
			const host = await pds(repo);
			const out: Entry[] = [];
			let cursor: string | undefined;
			do {
				const page = await json(
					`${host}/xrpc/com.atproto.repo.listRecords?repo=${repo}&collection=${collection}&limit=100${cursor ? `&cursor=${cursor}` : ''}`
				);
				out.push(...(page?.records ?? []));
				cursor = page?.cursor;
			} while (cursor && out.length < 500);
			return out;
		},
		// The PDS is resolved once per repository; blobs of the page owner need no extra request.
		blobUrl: (repo, cid) =>
			`${repo === did ? home : 'https://bsky.social'}/xrpc/com.atproto.sync.getBlob?did=${repo}&cid=${cid}`
	};
	return self;
}
