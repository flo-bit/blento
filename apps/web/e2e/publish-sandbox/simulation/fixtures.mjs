import { blankDocument } from '@atmo-dev/kit/page-editor/core';
import { collect } from './reader.mjs';
import { readFile } from 'node:fs/promises';
export const ids = [
	'did:web:identity.example',
	...['b', 'c', 'd'].map((c) => 'did:plc:' + c.repeat(24))
];
const cid = 'bafyreif73ynrbkkvjgpcvxnjb3o7cqyxlhhgkdadawprno7oifqt5msvyy';
export async function fixture(index, options = {}) {
	const did = ids[index];
	const handle = ['river.example', 'sky.example', 'new.example', 'river.example'][index];
	const profile = {
		did,
		handle,
		displayName: ['River Lane', 'Sky Day', 'Fresh Start', 'Other River'][index],
		avatar: `https://cdn.bsky.app/img/avatar/plain/${did}/${cid}@jpeg`
	};
	const records = {};
	function add(name, key, value) {
		(records[name] ??= []).push({
			uri: `at://${did}/${name}/${key}`,
			cid,
			value: { $type: name, ...value }
		});
	}
	options.seed?.(add);
	if (options.failedFeed) add('app.bsky.feed.post', 'unavailable', {});
	if (index === 0) {
		const doc = blankDocument(did, '3lcqwrgw7yy22');
		add('page.atmo.site', 'self', {
			...doc.site.value,
			name: 'River studio',
			navigation: [{ uri: `at://${did}/page.atmo.page/3lcqwrgw7yy23`, label: 'About' }]
		});
		add('page.atmo.page', doc.pages[0].rkey, doc.pages[0].value);
		add('page.atmo.page', '3lcqwrgw7yy23', {
			...doc.pages[0].value,
			title: 'About',
			path: '/about'
		});
		add('site.standard.publication', 'news', { name: 'River news', url: 'https://news.example' });
		add('site.standard.publication', 'blento.self', {
			name: 'Old site',
			url: 'https://old.example'
		});
		add('site.standard.publication', 'unused', {
			name: 'Empty blog',
			url: 'https://empty.example'
		});
		const createdAt = '2026-03-01T10:00:00Z';
		add('social.popfeed.feed.review', 'film', { title: 'The River Movie', rating: 8, createdAt });
		add('at.margin.bookmark', 'book', {
			title: 'River bookmark',
			source: 'https://book.example',
			createdAt
		});
		add('at.margin.highlight', 'quote', {
			target: { source: 'https://book.example', selector: { exact: 'River quote' } },
			createdAt
		});
		add('network.cosmik.collection', 'books', { name: 'River books' });
		add('network.cosmik.collection', 'notes', { name: 'River notes' });
		add('network.cosmik.card', 'note', { type: 'NOTE', content: { text: 'Reading by the water' } });
		add('network.cosmik.collectionLink', 'join', {
			collection: { uri: `at://${did}/network.cosmik.collection/books` },
			card: { uri: `at://${did}/network.cosmik.card/note` }
		});
		add('site.standard.document', 'essay', {
			site: `at://${did}/site.standard.publication/news`,
			path: '/essay',
			title: 'First River Essay',
			publishedAt: '2026-03-01T10:00:00Z'
		});
		add('community.lexicon.calendar.event', 'show', {
			name: 'Gallery opening',
			startsAt: '2035-09-10T12:00:00Z'
		});
		add('app.bsky.feed.post', 'studio', { text: 'Studio day', createdAt: '2026-04-01T10:00:00Z' });
		add('app.bsky.feed.post', 'garden', { text: 'Garden day', createdAt: '2026-03-31T10:00:00Z' });
	}
	if (index === 1)
		for (const [i, cardType] of ['link', 'dino-game'].entries())
			add('app.blento.card', `3mcard222222${i + 2}`, {
				id: `3mcard222222${i + 2}`,
				cardType,
				cardData: { title: 'Sky link', href: 'https://outbound.example' },
				x: 0,
				y: i,
				w: 2,
				h: 2,
				mobileX: 0,
				mobileY: i,
				mobileW: 4,
				mobileH: 4,
				version: 2,
				page: 'blento.self'
			});
	const host = index === 1 ? 'test.us-east.host.bsky.network' : 'independent.pds.example';
	return collect(
		options.actor ?? handle,
		new AbortController().signal,
		async (hostname, path, signal, consume) => {
			options.reads?.push([hostname, path]);
			const url = new URL(`https://${hostname}${path}`);
			let value;
			if (hostname === 'public.api.bsky.app' && path.includes('getProfile')) {
				if (options.noProfile) throw Error('No Bluesky profile');
				value = profile;
			} else if (hostname === handle && path === '/.well-known/atproto-did' && !options.dns)
				return Buffer.from(did);
			else if (
				hostname === 'mozilla.cloudflare-dns.com' &&
				options.dns &&
				url.searchParams.get('name') === `_atproto.${handle}`
			) {
				const name = `_atproto.${handle}`;
				value = {
					Status: 0,
					TC: false,
					RD: true,
					RA: true,
					AD: false,
					CD: false,
					Question: [{ name, type: 16 }],
					Answer: [{ name, type: 16, TTL: 120, data: `"did=${did}"` }]
				};
			} else if (
				did.startsWith('did:web:')
					? hostname === did.slice(8) && path === '/.well-known/did.json'
					: hostname === 'plc.directory' && path === `/${did}`
			)
				value = {
					id: options.documentDid ?? did,
					alsoKnownAs: options.noHandle ? [] : [`at://${handle}`],
					service: [
						{
							id: '#atproto_pds',
							type: 'AtprotoPersonalDataServer',
							serviceEndpoint: options.endpoint ?? `https://${host}`
						}
					]
				};
			else if (hostname === host && path.includes('describeRepo'))
				value = { did: options.repoDid ?? did, collections: Object.keys(records) };
			else if (hostname === host && path.includes('listRecords')) {
				const name = url.searchParams.get('collection');
				value = { records: records[name], cursor: options.truncated === name ? 'next' : undefined };
			} else if (hostname === host && path.includes('getBlob')) {
				options.blobs?.push(url.searchParams.get('cid'));
				return readFile(new URL('../../../static/home/preview/fruit.webp', import.meta.url));
			} else if (hostname === 'public.api.bsky.app' && path.includes('getAuthorFeed')) {
				if (options.failedFeed) throw Error('Feed unavailable');
				value = {
					feed: records['app.bsky.feed.post'].map((post) => ({
						post: {
							uri: post.uri,
							cid,
							record: post.value,
							author: profile,
							indexedAt: post.value.createdAt,
							embed: {
								$type: 'app.bsky.embed.images#view',
								images: Array.from({ length: 3 }, (_, i) => ({
									thumb: `${profile.avatar}?i=${i}`,
									fullsize: `${profile.avatar}?i=${i}`,
									alt: `Fruit ${i}`
								}))
							}
						}
					}))
				};
			} else throw Error('Unexpected public read');
			const bytes = Buffer.from(JSON.stringify(value));
			if (signal.aborted || !consume(bytes.length)) throw Error('Budget');
			return bytes;
		}
	);
}
