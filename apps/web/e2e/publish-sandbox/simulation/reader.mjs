// The only network-capable part of the simulator. No generic fetch, redirects, proxy,
// ambient credentials or URLs from records. Only identity and AT Protocol APIs.
import { get } from 'node:https';
import { lookup } from 'node:dns';
import { isHandle, isRecordKey } from '@atcute/lexicons/syntax';
import {
	CompositeHandleResolver,
	DohJsonHandleResolver,
	LocalActorResolver,
	WellKnownHandleResolver
} from '@atcute/identity-resolver';

const app = 'public.api.bsky.app';
const plc = /^did:plc:[a-z2-7]{24}$/;
const publicName = (name) => isHandle(name) && !/\.(invalid|local|localhost|internal)$/i.test(name);
const supportedDid = (did) =>
	plc.test(did) || (did.startsWith('did:web:') && publicName(did.slice(8)));
const cid = /^b[a-z2-7]{20,100}$/;
const MiB = 1024 ** 2;
const groups = {
	'page.atmo.site': 2,
	'page.atmo.page': 50,
	'app.blento.card': 100,
	'app.blento.node': 100,
	'app.blento.section': 100,
	'app.blento.page': 50,
	'site.standard.publication': 100,
	'site.standard.document': 20,
	'community.lexicon.calendar.event': 20,
	'xyz.statusphere.status': 3,
	'io.zzstoatzz.status.record': 10,
	'social.grain.gallery': 12,
	'fm.teal.alpha.feed.play': 10,
	'app.rocksky.scrobble': 10
};

// Keep only the page association and an omission marker for migrateForDraft. Node
// content carries media inline; deleting individual image fields misses previews.
function redactLegacy(record) {
	const { value } = record;
	const privateCard = (card) =>
		card &&
		(['privateImage', 'secretImage'].includes(card.cardType) ||
			card.encryptedImage !== undefined ||
			card.cardData?.encryptedImage !== undefined);
	if (!privateCard(value) && !privateCard(value.content)) return;
	const marker = { cardType: 'privateImage' };
	record.value = {
		$type: value.$type,
		...(typeof value.page === 'string' && { page: value.page }),
		...(value.$type === 'app.blento.node'
			? { kind: 'leaf', content: marker }
			: { ...marker, cardData: {} })
	};
}

export function publicAddress(ip) {
	const [a, b] = ip.split('.').map(Number);
	return (
		a > 0 &&
		a < 224 &&
		![10, 127].includes(a) &&
		!(a === 100 && b >= 64 && b < 128) &&
		!(a === 169 && b === 254) &&
		!(a === 172 && b >= 16 && b <= 31) &&
		!(a === 192 && [0, 88, 168].includes(b)) &&
		!(a === 198 && [18, 19, 51].includes(b)) &&
		!(a === 203 && b === 0)
	);
}
function request(hostname, path, signal, consume) {
	return new Promise((resolve, reject) => {
		get(
			{
				hostname,
				path,
				signal,
				agent: false,
				headers: path.startsWith('/dns-query?') ? { accept: 'application/dns-json' } : {},
				family: 4,
				lookup(name, _, done) {
					lookup(name, 4, (error, ip) =>
						error || !publicAddress(ip)
							? done(error || Error('Blocked address'))
							: done(null, ip, 4)
					);
				}
			},
			(res) => {
				if (res.statusCode !== 200) {
					res.destroy();
					reject(Error('Read failed'));
					return;
				}
				const chunks = [];
				res.on('data', (chunk) => {
					if (!consume(chunk.length)) res.destroy(Error('Budget exceeded'));
					else chunks.push(chunk);
				});
				res.on('error', reject);
				res.on('end', () => resolve(Buffer.concat(chunks)));
			}
		).on('error', reject);
	});
}

export function validActor(actor) {
	return typeof actor === 'string' && (publicName(actor) || supportedDid(actor));
}

export async function collect(actor, cancel, read = request) {
	if (!validActor(actor)) throw Error('Invalid public handle');
	const signal = AbortSignal.any([cancel, AbortSignal.timeout(25000)]);
	let remaining = 16 * MiB;
	const bytes = (host, path, cap = MiB, parent = signal) => {
		// IP literals bypass https.request's DNS callback. Require a DNS name here,
		// then check and pin its IPv4 address in the connection's own lookup.
		if (!publicName(host)) throw Error('Expected a public hostname');
		return read(host, path, AbortSignal.any([signal, parent, AbortSignal.timeout(6000)]), (n) => {
			remaining -= n;
			cap -= n;
			return cap >= 0 && remaining >= 0;
		});
	};
	const json = async (host, path, cap) => JSON.parse((await bytes(host, path, cap)).toString());
	const rpc = (host, method, params, cap) =>
		json(host, `/xrpc/${method}?${new URLSearchParams(params)}`, cap);
	// Match the app's DNS TXT and HTTPS handle discovery without loading its auth or env.
	const fetch = async (url, init) =>
		new Response(await bytes(url.hostname, url.pathname + url.search, 16384, init.signal), {
			headers: { 'content-type': 'application/json' }
		});
	const resolver = new LocalActorResolver({
		handleResolver: new CompositeHandleResolver({
			methods: {
				dns: new DohJsonHandleResolver({
					dohUrl: 'https://mozilla.cloudflare-dns.com/dns-query',
					fetch
				}),
				http: new WellKnownHandleResolver({ fetch })
			}
		}),
		didDocumentResolver: {
			async resolve(did) {
				if (!supportedDid(did)) throw Error('Unsupported DID');
				const doc = plc.test(did)
					? await json('plc.directory', `/${did}`, 64000)
					: await json(did.slice(8), '/.well-known/did.json', 64000);
				if (doc.id !== did) throw Error('Identity mismatch');
				return doc;
			}
		}
	});
	const { did, handle, pds } = await resolver.resolve(actor, { signal });
	if (!supportedDid(actor) && handle !== actor) throw Error('Identity mismatch');
	const { hostname: host, protocol, port, username, password } = new URL(pds);
	if (protocol !== 'https:' || port || username || password)
		throw Error('Expected a public HTTPS PDS');
	const repo = await rpc(host, 'com.atproto.repo.describeRepo', { repo: did }, 128000);
	if (
		repo.did !== did ||
		!Array.isArray(repo.collections) ||
		repo.collections.length > 1000 ||
		!repo.collections.every((c) => typeof c === 'string' && c.length <= 317)
	)
		throw Error('Unverified repository');
	const collections = repo.collections;
	const records = {};
	const warnings = [];
	async function batch(items, run) {
		for (let i = 0; i < items.length; i += 3) await Promise.all(items.slice(i, i + 3).map(run));
	}
	await batch(
		Object.entries(groups).filter(([name]) => collections.includes(name)),
		async ([collection, limit]) => {
			try {
				const list = (params) =>
					rpc(host, 'com.atproto.repo.listRecords', { repo: did, collection, ...params }, 2 * MiB);
				const response = await list({ limit });
				const prefix = `at://${did}/${collection}/`;
				if (
					!Array.isArray(response.records) ||
					response.records.length > limit ||
					!response.records.every(
						(r) =>
							typeof r.uri === 'string' &&
							r.uri.startsWith(prefix) &&
							isRecordKey(r.uri.slice(prefix.length)) &&
							r.value?.$type === collection &&
							cid.test(r.cid)
					)
				)
					throw Error('Invalid records');
				// A PDS can return the last key as a cursor even at the end of a collection.
				if (
					response.cursor &&
					(typeof response.cursor !== 'string' ||
						response.cursor.length > 1024 ||
						(await list({ cursor: response.cursor, limit: 1 })).records.length)
				) {
					if (
						collection.startsWith('page.atmo.') ||
						collection.startsWith('app.blento.') ||
						collection === 'site.standard.publication'
					)
						throw Error('Incomplete collection');
					warnings.push(`${collection} limited to ${limit}`);
				}
				if (collection === 'app.blento.card' || collection === 'app.blento.node')
					response.records.forEach(redactLegacy);
				records[collection] = response.records;
			} catch {
				warnings.push(`${collection} unavailable`);
			}
		}
	);
	const unavailable = (name) => collections.includes(name) && !Object.hasOwn(records, name);
	const website = ['page.atmo.site', 'page.atmo.page'].some(unavailable)
		? 'unknown'
		: records['page.atmo.site']?.some((r) => r.uri.endsWith('/self'))
			? 'present'
			: 'missing';
	const legacy = Object.keys(groups).some(
		(c) => (c.startsWith('app.blento.') || c === 'site.standard.publication') && unavailable(c)
	)
		? 'unknown'
		: records['app.blento.card']?.length ||
			  records['app.blento.node']?.some((r) => r.value.kind !== 'container')
			? 'present'
			: 'missing';
	const profile = { did, handle };
	try {
		const source = await rpc(app, 'app.bsky.actor.getProfile', { actor: did }, 64000);
		if (source.did !== did) throw Error('Wrong profile');
		for (const field of ['displayName', 'description', 'website', 'avatar'])
			if (typeof source[field] === 'string') profile[field] = source[field];
	} catch {
		warnings.push('Bluesky profile unavailable');
	}
	let feed;
	if (collections.includes('app.bsky.feed.post'))
		try {
			const result = await rpc(
				app,
				'app.bsky.feed.getAuthorFeed',
				{ actor: did, filter: 'posts_no_replies', limit: 20 },
				2 * MiB
			);
			feed = result.feed
				.slice(0, 20)
				.filter(
					({ post, reason }) =>
						!reason &&
						post.author.did === did &&
						post.uri.startsWith(`at://${did}/app.bsky.feed.post/`)
				)
				.map(({ post }) => ({
					post: {
						uri: post.uri,
						cid: post.cid,
						author: profile,
						record: post.record,
						indexedAt: post.indexedAt,
						labels: post.labels,
						embed: post.embed?.$type === 'app.bsky.embed.images#view' ? post.embed : undefined
					}
				}));
		} catch {
			warnings.push('Posts unavailable');
		}
	else feed = [];
	const media = new Set();
	function add(url) {
		if (typeof url === 'string' && url.includes(`/plain/${did}/`))
			media.add(url.split('/').pop().split('@')[0]);
	}
	add(profile.avatar);
	JSON.stringify(records, (_, v) => {
		if (v?.$type === 'blob' && v.mimeType?.startsWith?.('image/') && cid.test(v.ref?.$link))
			media.add(v.ref.$link);
		return v;
	});
	for (const entry of feed ?? [])
		for (const image of entry.post.embed?.images ?? []) add(image.thumb);
	const images = {};
	await batch([...media].filter((c) => cid.test(c)).slice(0, 24), async (key) => {
		try {
			const file = await bytes(
				host,
				`/xrpc/com.atproto.sync.getBlob?${new URLSearchParams({ did, cid: key })}`,
				2 * MiB
			);
			const type =
				file[0] === 255 && file[1] === 216
					? 'jpeg'
					: file.readUInt32BE(0) === 0x89504e47
						? 'png'
						: file.toString('ascii', 8, 12) === 'WEBP'
							? 'webp'
							: undefined;
			if (type) images[key] = { type: `image/${type}`, data: file.toString('base64') };
		} catch {
			/* Optional media never makes a record disappear. */
		}
	});
	if (Object.keys(images).length < media.size)
		warnings.push('Some images unavailable. Publishing may need replacements.');
	// A starter can reuse an owner's image blob only when this snapshot includes it.
	for (const { post } of feed ?? []) {
		const media = post.record?.embed;
		if (media?.$type === 'app.bsky.embed.images' && Array.isArray(media.images))
			media.images = media.images.filter((row) => Object.hasOwn(images, row?.image?.ref?.$link));
	}
	return { did, handle, profile, collections, records, website, legacy, feed, images, warnings };
}
