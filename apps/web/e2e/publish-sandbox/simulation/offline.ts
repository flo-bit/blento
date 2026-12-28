import { data, identity, did, handle, local } from './session.ts';
import { repo, imageUrl, snapshot } from '../repo.ts';

// There is no server-rendered replacement for liveCanvas here. A fulfilled
// refresh (even undefined) tells the editor to retire its snapshot feed results.
export async function previewPage(): Promise<never> {
	throw Error('Server preview unavailable in Simulation');
}

export const pds = 'https://snapshot.example';
const bsky = 'https://public.api.bsky.app';
declare const __TEMPLATE_PHOTOS__: Record<string, string>;
const photos: Record<string, string> = __TEMPLATE_PHOTOS__;
function fallback(url: URL) {
	return url.origin === location.origin && Object.hasOwn(photos, url.pathname)
		? photos[url.pathname]
		: undefined;
}
const records = data!.records;
const feed = data!.feed;
const collections = data!.collections;
export const profile = { ...data!.profile };
function media(url: string) {
	const local = URL.canParse(url, location.href) && fallback(new URL(url, location.href));
	if (local) return local;
	const marker = `/plain/${did}/`;
	if (url.includes(marker)) return imageUrl(url.split(marker)[1].split('@')[0]);
	if (url.startsWith(pds + '/xrpc/com.atproto.sync.getBlob?'))
		return imageUrl(new URL(url).searchParams.get('cid') ?? '');
}
// Satisfy the normal @blento/sources readers in memory, including DID discovery. No fallback.
const documentUrl = did.startsWith('did:web:')
	? `https://${did.slice(8)}/.well-known/did.json`
	: `https://plc.directory/${did}`;
function respond(url: URL) {
	const params = url.searchParams;
	const method = url.pathname.slice('/xrpc/'.length);
	if (url.href === documentUrl)
		return Response.json({
			id: did,
			service: [{ id: '#atproto_pds', type: 'AtprotoPersonalDataServer', serviceEndpoint: pds }]
		});
	if (url.origin === pds && params.get('repo') === did) {
		if (method === 'com.atproto.repo.describeRepo')
			return Response.json({
				did,
				handle,
				collections,
				handleIsCorrect: handle !== 'handle.invalid',
				didDoc: { id: did }
			});
		const collection = params.get('collection') ?? '';
		if (Object.hasOwn(records, collection) || !collections.includes(collection)) {
			const rows = Object.hasOwn(records, collection) ? records[collection] : [];
			if (method === 'com.atproto.repo.listRecords') {
				if (params.has('cursor')) throw Error('Snapshot limit reached');
				const limited = data!.warnings.some((w) => w.startsWith(`${collection} limited to `));
				const page = rows.slice(0, Number(params.get('limit') ?? 100));
				// External artwork is blocked. Let the shelf show its title placeholder rather
				// than leaving a blank poster after the media guard strips the URL.
				if (collection === 'social.popfeed.feed.review') {
					return Response.json({
						records: page.map((row) => ({
							...row,
							value: {
								...row.value,
								posterUrl: undefined,
								backdropUrl: undefined
							}
						}))
					});
				}
				return Response.json({ records: page, ...(limited && { cursor: 'limited' }) });
			}
			if (method === 'com.atproto.repo.getRecord') {
				const record = rows.find(
					(r) => r.uri === `at://${did}/${collection}/${params.get('rkey')}`
				);
				if (record) return Response.json(record);
			}
		}
	}
	if (url.origin === bsky && feed) {
		if (method === 'app.bsky.feed.getAuthorFeed' && params.get('actor') === did)
			return Response.json({
				feed: feed
					.filter((e) => params.get('filter') !== 'posts_with_media' || e.post.embed)
					.slice(0, Number(params.get('limit') ?? 20))
			});
		if (method === 'app.bsky.feed.getPosts')
			return Response.json({
				posts: feed.map((e) => e.post).filter((p) => params.getAll('uris').includes(p.uri))
			});
	}
	throw Error('Not in the local snapshot');
}
export async function setup() {
	const read = window.fetch.bind(window);
	window.fetch = async (input, init) => {
		const url = new URL(input instanceof Request ? input.url : input, location.href);
		if ((init?.method ?? (input instanceof Request ? input.method : 'GET')) !== 'GET')
			throw Error('Local only');
		if (url.protocol === 'blob:' || url.protocol === 'data:') return read(input, init);
		const asset = fallback(url);
		if (asset) return read(asset);
		return respond(url);
	};
	window.open = () => null;
	Object.defineProperty(navigator, 'share', { value: undefined });
	Object.defineProperty(navigator, 'sendBeacon', { value: () => false });
	function guard(node: Element) {
		if (node.matches('a,area')) {
			const href = node.getAttribute('href');
			if (href === `${location.origin}/p/${handle}`) node.setAttribute('data-local-view', '');
			if (href && !local(href)) node.removeAttribute('href');
			node.removeAttribute('target');
			node.removeAttribute('ping');
		}
		if (node.matches('img,source,video')) {
			const src = node.getAttribute('src');
			if (src && !/^(blob:|data:)/.test(src)) {
				const localUrl = media(src);
				if (localUrl) node.setAttribute('src', localUrl);
				else node.removeAttribute('src');
			}
			if (node.hasAttribute('srcset')) node.removeAttribute('srcset');
		}
	}
	new MutationObserver((changes) => {
		for (const change of changes) {
			if (change.type === 'attributes' && change.target instanceof Element) guard(change.target);
			for (const node of change.addedNodes)
				if (node instanceof Element) {
					guard(node);
					node.querySelectorAll('a,area,img,source,video').forEach(guard);
				}
		}
	}).observe(document.body, {
		childList: true,
		subtree: true,
		attributes: true,
		attributeFilter: ['href', 'src', 'srcset', 'target', 'ping']
	});
	for (const name of ['click', 'auxclick'])
		window.addEventListener(
			name,
			(e) => {
				const anchor = e.target instanceof Element && e.target.closest('a,area');
				if (!anchor) return;
				const href = anchor.getAttribute('href');
				if (!href || !local(href)) {
					e.preventDefault();
					if (anchor.hasAttribute('data-local-view') || href === `${location.origin}/p/${handle}`)
						parent.postMessage('view', location.origin);
				}
			},
			true
		);
	for (const [name, rows] of Object.entries(records)) {
		if (name.startsWith('page.atmo.') && identity!.mode !== 'Website') continue;
		for (const r of rows)
			repo.records.set(r.uri.slice(`at://${did}/`.length), { cid: r.cid, value: r.value });
	}
	for (const [key, file] of Object.entries(data!.images))
		repo.blobs.set(key, {
			bytes: Uint8Array.from(atob(file.data), (c) => c.charCodeAt(0)),
			mimeType: file.type
		});
	await snapshot();
	if (profile.avatar) profile.avatar = media(profile.avatar);
}
