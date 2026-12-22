import { blankDocument } from '@atmo-dev/kit/page-editor/core';
import { collect } from './reader.mjs';
import { readFile } from 'node:fs/promises';
export const ids = ['a', 'b', 'c', 'd'].map((c) => 'did:plc:' + c.repeat(24));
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
	const host = 'test.us-east.host.bsky.network';
	return collect(handle, new AbortController().signal, async (hostname, path, signal, consume) => {
		const url = new URL(`https://${hostname}${path}`);
		let value;
		if (hostname === 'public.api.bsky.app' && path.includes('getProfile')) value = profile;
		else if (hostname === 'plc.directory')
			value = {
				id: did,
				alsoKnownAs: [`at://${handle}`],
				service: [{ id: '#atproto_pds', serviceEndpoint: options.endpoint ?? `https://${host}` }]
			};
		else if (hostname === host && path.includes('describeRepo'))
			value = { did, handle, handleIsCorrect: true, collections: Object.keys(records) };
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
	});
}
