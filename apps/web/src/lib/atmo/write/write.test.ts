import { describe, expect, it } from 'vitest';
import { validateRecord } from '@atmo-dev/kit/page';
import {
	TILES,
	blobCid,
	migrate,
	type LegacyRecord,
	type LegacyRepo
} from '@blento/legacy-migrate';
import type { AnyNode } from '#lib/page/bridge/item.ts';
import {
	PAGE,
	SITE,
	bentoGrids,
	docFromMigration,
	sectionsOf,
	type EditorDoc
} from '../editor/tree.ts';
import { COPY_LIMIT, prepareCopy } from './blob.ts';
import { isSafeSvg, isSafeUri, pageIssues, siteIssues } from '@atmo-dev/kit/page';
import { FakeRepo } from './fake-repo.ts';
import { atmoWriteRefusal } from './guard.ts';
import { hasUnsent, markStored, saveSite } from './save.ts';
import { setColor, setPreset, setScheme } from '../editor/look.ts';
import { copyRefusalFor, decodeDataImage, runTasks, TASK_ORDER, WriteError } from './tasks.ts';

const did = 'did:plc:alice';
const text = (value: string) => new TextEncoder().encode(value);
const PNG = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1, 2, 3]);
const MP4 = new Uint8Array([0, 0, 0, 24, 0x66, 0x74, 0x79, 0x70, 0x69, 0x73, 0x6f, 0x6d, 9, 9]);
const SVG = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1 1"><path d="M0 0h1v1z"/></svg>';
const HOSTILE_SVG =
	'<svg xmlns="http://www.w3.org/2000/svg" onload="alert(1)"><script>1</script></svg>';

function card(rkey: string, cardType: string, cardData: object, extra: object = {}): LegacyRecord {
	return {
		uri: `at://${did}/app.blento.card/${rkey}`,
		value: {
			cardType,
			cardData,
			x: 0,
			y: 0,
			w: 2,
			h: 2,
			mobileX: 0,
			mobileY: 0,
			mobileW: 4,
			mobileH: 4,
			version: 2,
			page: 'blento.self',
			...extra
		}
	};
}

function site(cards: LegacyRecord[], more: Partial<LegacyRepo> = {}) {
	const legacy: LegacyRepo = { did, cards, ...more };
	const repo = new FakeRepo(did);
	for (const record of [...cards, ...(more.pages ?? [])]) {
		const [, , , collection, rkey] = record.uri.split('/');
		repo.seed(collection, rkey, record.value);
	}
	const doc = docFromMigration(did, migrate(legacy)!);
	return { repo, doc, legacy };
}

const node = (doc: EditorDoc, id: string) =>
	bentoGrids(doc.pages[0].value)[0].children!.find((child) => child.id === id) as AnyNode;
const homeKey = (doc: EditorDoc) => doc.pages[0].rkey;

describe('write-step tasks', () => {
	it('resolveHandle: a handle in an AT URI becomes its DID', async () => {
		const { repo, doc } = site([
			card('3post', 'blueskyPost', { uri: 'at://bob.test/app.bsky.feed.post/3k' }),
			card('3guest', 'guestbook', { uri: 'at://bob.test/app.bsky.feed.post/3k' })
		]);
		repo.handles['bob.test'] = 'did:plc:bob';
		expect(await runTasks(doc, repo)).toEqual([]);
		expect(node(doc, '3post').content).toMatchObject({
			uri: 'at://did:plc:bob/app.bsky.feed.post/3k'
		});
		expect(JSON.stringify(node(doc, '3guest').inputs)).toContain(
			'at://did:plc:bob/app.bsky.feed.post/3k'
		);
		expect(doc.todo).toEqual([]);
	});

	it('resolveHandle: a handle that does not exist leaves the fallback link', async () => {
		const { repo, doc } = site([
			card('3post', 'blueskyPost', {
				uri: 'at://gone.test/app.bsky.feed.post/3k',
				href: 'https://bsky.app/profile/gone.test/post/3k'
			}),
			card('3event', 'event', { uri: 'at://gone.test/community.lexicon.calendar.event/3k' })
		]);
		const skipped = await runTasks(doc, repo);
		expect(skipped.map((entry) => entry.task.node).sort()).toEqual(['3event', '3post']);
		expect(node(doc, '3post')).toMatchObject({
			kind: 'leaf',
			content: {
				$type: 'page.atmo.content#link',
				uri: 'https://bsky.app/profile/gone.test/post/3k'
			}
		});
		expect(node(doc, '3post').fallback).toBeUndefined();
		// Without a fallback link: text.
		expect(node(doc, '3event').content).toMatchObject({ $type: 'page.atmo.content#text' });
		expect(JSON.stringify(doc.pages[0].value)).not.toContain('gone.test/app.bsky');
		expect(validateRecord(doc.pages[0].value)).toEqual([]);
	});

	it('resolveHandle: a lookup that fails stops the save', async () => {
		const { repo, doc } = site([
			card('3post', 'blueskyPost', { uri: 'at://bob.test/app.bsky.feed.post/3k' })
		]);
		repo.fail = (call) => call.startsWith('resolveHandle');
		await expect(runTasks(doc, repo)).rejects.toThrow();
		expect(doc.todo).toHaveLength(1);
	});

	it('uploadImage: an external image goes through the proxy and becomes a blob', async () => {
		const { repo, doc } = site([
			card('3link', 'link', {
				href: 'https://example.com/',
				title: 'Example',
				image: 'https://example.com/og.png',
				favicon: 'https://example.com/icon.png',
				showBackgroundImage: true
			}),
			card('3image', 'image', { image: 'https://example.com/photo.png', alt: 'A photo' })
		]);
		repo.web['https://example.com/og.png'] = { bytes: PNG, mimeType: 'image/png' };
		repo.web['https://example.com/icon.png'] = { bytes: PNG, mimeType: 'image/png' };
		repo.web['https://example.com/photo.png'] = { bytes: PNG, mimeType: 'image/png' };
		expect(await runTasks(doc, repo)).toEqual([]);
		const blob = { $type: 'blob', ref: { $link: blobCid(PNG) }, mimeType: 'image/png' };
		expect(node(doc, '3link')).toMatchObject({
			content: {
				$type: 'page.atmo.content#link',
				image: { image: blob, aspectRatio: { width: 4, height: 3 } },
				icon: { image: blob }
			},
			presentation: { $type: 'page.atmo.presentation#image' }
		});
		expect((node(doc, '3link').content as { icon: object }).icon).not.toHaveProperty('aspectRatio');
		// An image card without a link of its own is a plain image, not a link to the old URL.
		expect(node(doc, '3image').content).toEqual({
			$type: 'page.atmo.content#image',
			image: { ...blob, size: PNG.length },
			alt: 'A photo',
			aspectRatio: { width: 4, height: 3 }
		});
		expect(node(doc, '3image').presentation).toBeUndefined();
		expect(JSON.stringify(doc.pages[0].value)).not.toContain('photo.png');
		expect(validateRecord(doc.pages[0].value)).toEqual([]);
	});

	it('uploadImage: a data: image is decoded here and never sent to the proxy', async () => {
		const { repo, doc } = site([
			card('3link', 'link', {
				href: 'https://example.com/',
				title: 'Example',
				favicon: `data:image/png;base64,${btoa(String.fromCharCode(...PNG))}`
			})
		]);
		await runTasks(doc, repo);
		expect(repo.log.filter((call) => call.startsWith('fetchImage'))).toEqual([]);
		expect((node(doc, '3link').content as { icon: object }).icon).toMatchObject({
			image: { ref: { $link: blobCid(PNG) }, mimeType: 'image/png' }
		});
	});

	it('uploadImage: an image that cannot be fetched leaves the link a link', async () => {
		const { repo, doc } = site([
			card('3link', 'link', {
				href: 'https://example.com/',
				title: 'Example',
				image: 'http://169.254.169.254/latest/meta-data',
				showBackgroundImage: true
			}),
			card('3svg', 'link', {
				href: 'https://example.org/',
				title: 'Org',
				favicon: `data:image/svg+xml,${encodeURIComponent(HOSTILE_SVG)}`
			})
		]);
		const skipped = await runTasks(doc, repo);
		expect(skipped).toHaveLength(2);
		expect(node(doc, '3link').content).toEqual({
			$type: 'page.atmo.content#link',
			uri: 'https://example.com/',
			title: 'Example'
		});
		expect(node(doc, '3link').presentation).toBeUndefined();
		// The hostile SVG never became a blob.
		expect(repo.blobs.size).toBe(0);
		expect(node(doc, '3svg').content).not.toHaveProperty('icon');
		expect(validateRecord(doc.pages[0].value)).toEqual([]);
	});

	it('reuploadBlob: an SVG stored as XML gets a new CID and the image type', async () => {
		const repo = new FakeRepo(did);
		const old = repo.seedBlob(text(SVG), 'application/xml');
		const { doc } = site([
			card('3svg', 'image', { image: old, alt: 'Logo', aspectRatio: { width: 1, height: 1 } }),
			card('3linked', 'image', { image: old, href: 'https://example.com/' })
		]);
		expect(await runTasks(doc, repo)).toEqual([]);
		const expected = blobCid(text(`${SVG}\n`));
		expect(expected).not.toBe(old.ref.$link);
		expect(node(doc, '3svg').content).toEqual({
			$type: 'page.atmo.content#image',
			image: {
				$type: 'blob',
				ref: { $link: expected },
				mimeType: 'image/svg+xml',
				size: SVG.length + 1
			},
			alt: 'Logo',
			aspectRatio: { width: 1, height: 1 }
		});
		expect(node(doc, '3linked').content).toMatchObject({
			$type: 'page.atmo.content#link',
			image: { image: { ref: { $link: expected }, mimeType: 'image/svg+xml' } }
		});
		// The PDS serves the new CID as SVG; the old one keeps its old type.
		expect(repo.blobs.get(expected)?.mimeType).toBe('image/svg+xml');
		expect(repo.blobs.get(old.ref.$link)?.mimeType).toBe('application/xml');
		expect(validateRecord(doc.pages[0].value)).toEqual([]);
	});

	it('reuploadBlob: a hostile or unreadable file is never re-typed as an image', async () => {
		const repo = new FakeRepo(did);
		const hostile = repo.seedBlob(text(HOSTILE_SVG), 'application/xml');
		const junk = repo.seedBlob(new Uint8Array([0xff, 0xfe, 0, 1]), 'application/octet-stream');
		const { doc } = site([
			card('3hostile', 'image', { image: hostile, alt: 'Logo' }),
			card('3junk', 'image', { image: junk, href: 'https://example.com/' })
		]);
		const skipped = await runTasks(doc, repo);
		expect(skipped.map((entry) => entry.reason)).toEqual([
			'the stored file is not a usable image (unsafe)',
			'the stored file is not a usable image (unsupported)'
		]);
		expect(repo.blobs.size).toBe(2);
		expect(node(doc, '3hostile').content).toEqual({
			$type: 'page.atmo.content#text',
			text: 'Logo'
		});
		expect(node(doc, '3junk')).toMatchObject({
			content: { $type: 'page.atmo.content#link', uri: 'https://example.com/' }
		});
		expect(node(doc, '3junk').presentation).toBeUndefined();
	});

	it('uploadDrawing: the SVG goes up as image/svg+xml under the CID the node holds', async () => {
		const strokes = JSON.stringify([
			{
				points: [
					[0, 0, 0.5],
					[10, 10, 0.5],
					[20, 5, 0.5]
				],
				size: 4
			}
		]);
		const { repo, doc } = site([
			card('3draw', 'draw', { strokesJson: strokes, viewBox: '0 0 100 50' })
		]);
		const held = (node(doc, '3draw').content as { image: { ref: { $link: string } } }).image;
		expect(await runTasks(doc, repo)).toEqual([]);
		expect(repo.log).toEqual(['uploadBlob image/svg+xml']);
		expect(repo.blobs.get(held.ref.$link)?.mimeType).toBe('image/svg+xml');
		expect((node(doc, '3draw').content as { image: unknown }).image).toEqual(held);
	});

	it('copyVideo: the owner’s own video becomes a video card; others stay links', async () => {
		const repo = new FakeRepo(did);
		const mine = repo.seedBlob(MP4, 'video/mp4');
		const playlist = (author: string, cid: string) =>
			`https://video.bsky.app/watch/${encodeURIComponent(author)}/${cid}/playlist.m3u8`;
		const { doc } = site([
			card('3mine', 'blueskyMedia', {
				video: { playlist: playlist(did, mine.ref.$link), alt: 'Clip' }
			}),
			card('3theirs', 'blueskyMedia', {
				video: { playlist: playlist('did:plc:bob', mine.ref.$link) }
			})
		]);
		// Even a task that names another account is refused, whatever put it there.
		doc.todo.push({
			kind: 'copyVideo',
			page: 'blento.self',
			node: '3theirs',
			did: 'did:plc:bob',
			cid: mine.ref.$link,
			mimeType: 'video/mp4'
		});
		const skipped = await runTasks(doc, repo);
		expect(skipped.map((entry) => entry.reason)).toEqual(["another account's video"]);
		expect(repo.log).toEqual(['copyOwnBlob video']);
		expect(node(doc, '3mine')).toMatchObject({
			content: { $type: 'page.atmo.card#video', video: { ref: mine.ref, mimeType: 'video/mp4' } },
			fallback: { title: 'Clip', uri: `https://bsky.app/profile/${did}` }
		});
		expect(node(doc, '3theirs').content).toMatchObject({ $type: 'page.atmo.content#link' });
		expect(validateRecord(doc.pages[0].value)).toEqual([]);
	});

	it('copyVideo: a video the PDS has no room for stays a link', async () => {
		const repo = new FakeRepo(did);
		const { doc } = site([
			card('3v', 'link', { href: 'https://bsky.app/profile/x', title: 'A video' })
		]);
		doc.todo = [
			{
				kind: 'copyVideo',
				page: 'blento.self',
				node: '3v',
				did,
				cid: 'bafkreimissing',
				mimeType: 'video/mp4'
			}
		];
		const skipped = await runTasks(doc, repo);
		expect(skipped[0].reason).toContain('could not be copied');
		expect(node(doc, '3v').content).toMatchObject({ $type: 'page.atmo.content#link' });
		// 40 MB: the copy is buffered in the Worker.
		expect(COPY_LIMIT.video).toBe(40_000_000);
		expect(prepareCopy(new Uint8Array(40_000_001), 'video')).toEqual({ refused: 'tooLarge' });
		const fits = new Uint8Array(40_000_000);
		fits.set(MP4);
		expect(prepareCopy(fits, 'video')).toMatchObject({ mimeType: 'video/mp4' });
	});

	it('copyVideo: a server that fails on the copy keeps the link, and the save goes on', async () => {
		const repo = new FakeRepo(did);
		const mine = repo.seedBlob(MP4, 'video/mp4');
		const { doc } = site([
			card('3mine', 'blueskyMedia', {
				video: {
					playlist: `https://video.bsky.app/watch/${encodeURIComponent(did)}/${mine.ref.$link}/playlist.m3u8`
				}
			})
		]);
		repo.fail = (name) => name === 'copyOwnBlob video';
		const result = await saveSite(doc, repo);
		expect(result.skipped.map((entry) => entry.reason)).toEqual([
			'the video could not be copied (failed)'
		]);
		expect(doc.todo).toEqual([]);
		expect(node(doc, '3mine').content).toMatchObject({ $type: 'page.atmo.content#link' });
		expect(JSON.stringify(repo.get(PAGE, homeKey(doc)))).not.toContain('card#video');
		expect(repo.get(SITE, 'self')).toBeDefined();

		// Which failures: any answer from a failed server, for a video only. Being signed out or
		// offline still stops the save, and so does every failure on an image.
		expect(copyRefusalFor({ status: 500 }, 'video')).toBe('failed');
		expect(copyRefusalFor({ status: 503 }, 'video')).toBe('failed');
		expect(copyRefusalFor({ status: 401 }, 'video')).toBeNull();
		expect(copyRefusalFor(new TypeError('Failed to fetch'), 'video')).toBeNull();
		expect(copyRefusalFor({ status: 500 }, 'image')).toBeNull();
	});

	it('runs the tasks in the plan’s order and is repeatable', async () => {
		const repo = new FakeRepo(did);
		const svg = repo.seedBlob(text(SVG), 'application/xml');
		const video = repo.seedBlob(MP4, 'video/mp4');
		const build = () =>
			site(
				[
					card('3video', 'blueskyMedia', {
						video: {
							playlist: `https://video.bsky.app/watch/${encodeURIComponent(did)}/${video.ref.$link}/playlist.m3u8`
						}
					}),
					card('3draw', 'draw', { strokesJson: '[]' }),
					card('3svg', 'image', { image: svg }),
					card('3image', 'image', { image: 'https://example.com/photo.png' }),
					card('3post', 'blueskyPost', { uri: 'at://bob.test/app.bsky.feed.post/3k' })
				],
				{
					publications: [
						{ uri: `at://${did}/site.standard.publication/blento.self`, value: { icon: svg } }
					]
				}
			).doc;
		repo.handles['bob.test'] = 'did:plc:bob';
		repo.web['https://example.com/photo.png'] = { bytes: PNG, mimeType: 'image/png' };

		const first = build();
		const kinds: string[] = [];
		await runTasks(first, repo, (kind) => kinds.push(kind));
		expect(kinds).toEqual(TASK_ORDER);

		// The same tasks again, as after a reload: the same records, no new blobs.
		const blobs = repo.blobs.size;
		const second = build();
		await runTasks(second, repo);
		expect(JSON.stringify(second.pages)).toBe(JSON.stringify(first.pages));
		expect(JSON.stringify(second.site)).toBe(JSON.stringify(first.site));
		expect(repo.blobs.size).toBe(blobs);
	});

	it('reuploadIcon: a site icon stored as XML becomes an image, unless one was picked', async () => {
		const repo = new FakeRepo(did);
		const svg = repo.seedBlob(text(SVG), 'application/xml');
		const legacy = {
			did,
			publications: [
				{ uri: `at://${did}/site.standard.publication/blento.self`, value: { icon: svg } }
			]
		};
		const doc = docFromMigration(did, migrate(legacy)!);
		expect(doc.todo).toMatchObject([{ kind: 'reuploadIcon', cid: svg.ref.$link }]);
		expect(await runTasks(doc, repo)).toEqual([]);
		const icon = (doc.site.value.icon as { image: { mimeType: string; ref: { $link: string } } })
			.image;
		expect(icon.mimeType).toBe('image/svg+xml');
		expect(icon.ref.$link).not.toBe(svg.ref.$link);
		expect(siteIssues(doc.site.value, did)).toEqual([]);

		const picked = docFromMigration(did, migrate(legacy)!);
		picked.site.value.icon = { image: repo.seedBlob(PNG, 'image/png') };
		const before = JSON.stringify(picked.site.value.icon);
		await runTasks(picked, repo);
		expect(JSON.stringify(picked.site.value.icon)).toBe(before);
	});

	it('decodes only the image types the format accepts', () => {
		expect(decodeDataImage('data:text/html,<script>1</script>')).toBeNull();
		expect(decodeDataImage('data:image/png;base64,')).toBeNull();
		expect(decodeDataImage('data:image/x-icon;base64,AAAA')).toBeNull();
		expect(decodeDataImage('data:image/png;base64,AQID')?.bytes).toEqual(new Uint8Array([1, 2, 3]));
	});
});

describe('saving a site', () => {
	const cards = [
		card('3text', 'text', { text: 'Hello' }),
		card('3image', 'image', { image: 'https://example.com/photo.png' }, { x: 2 }),
		card('3draw', 'draw', { strokesJson: '[]' }, { x: 4 })
	];
	const legacyPage: LegacyRecord = {
		uri: `at://${did}/app.blento.page/blento.self`,
		value: { name: 'Alice', preferences: { accentColor: 'teal' } }
	};
	const start = () => {
		const made = site(cards, { pages: [legacyPage] });
		made.repo.web['https://example.com/photo.png'] = { bytes: PNG, mimeType: 'image/png' };
		return made;
	};
	const legacyOf = (repo: FakeRepo) =>
		JSON.stringify([...repo.records].filter(([key]) => key.startsWith('app.blento.')));

	it('writes the tasks, then the pages, then site/self, and leaves legacy records alone', async () => {
		const { repo, doc } = start();
		const legacy = legacyOf(repo);
		const result = await saveSite(doc, repo);
		const key = homeKey(doc);
		expect(repo.log).toEqual([
			'fetchImage https://example.com/photo.png',
			'uploadBlob image/png',
			'uploadBlob image/svg+xml',
			`recordCid ${SITE}/self`,
			`recordCid ${PAGE}/${key}`,
			`putRecord ${PAGE}/${key}`,
			`putRecord ${SITE}/self`
		]);
		expect(result.written).toEqual([`at://${did}/${PAGE}/${key}`, `at://${did}/${SITE}/self`]);
		expect(repo.get(SITE, 'self')).toMatchObject({
			home: `at://${did}/${PAGE}/${key}`,
			name: 'Alice',
			theme: { accent: { name: 'teal' } }
		});
		expect(validateRecord(repo.get(SITE, 'self'))).toEqual([]);
		expect(validateRecord(repo.get(PAGE, key))).toEqual([]);
		expect(doc.migrated).toBe(true);
		expect(legacyOf(repo)).toBe(legacy);
	});

	it('a second save swaps on the CID of the first and writes only what changed', async () => {
		const { repo, doc } = start();
		await saveSite(doc, repo);
		const key = homeKey(doc);
		const pageCid = doc.pages[0].cid;
		repo.log = [];

		// Nothing changed: nothing is written.
		expect((await saveSite(doc, repo)).written).toEqual([]);
		expect(repo.log).toEqual([]);

		(node(doc, '3text').content as { text: string }).text = 'Edited';
		const puts: unknown[] = [];
		const put = repo.putRecord.bind(repo);
		repo.putRecord = async (input) => (puts.push(input.swapRecord), put(input));
		expect((await saveSite(doc, repo)).written).toEqual([`at://${did}/${PAGE}/${key}`]);
		expect(puts).toEqual([pageCid]);
		expect(doc.pages[0].cid).not.toBe(pageCid);
		expect(JSON.stringify(repo.get(PAGE, key))).toContain('Edited');
	});

	it('a page changed elsewhere is not overwritten', async () => {
		const { repo, doc } = start();
		await saveSite(doc, repo);
		repo.seed(PAGE, homeKey(doc), { ...doc.pages[0].value, title: 'From another tab' });
		(node(doc, '3text').content as { text: string }).text = 'Mine';
		await expect(saveSite(doc, repo)).rejects.toMatchObject({ kind: 'conflict' });
		expect(repo.get(PAGE, homeKey(doc))).toMatchObject({ title: 'From another tab' });
	});

	it('a site that was migrated meanwhile is not overwritten, and neither are its pages', async () => {
		const { repo, doc } = start();
		// The other save used the same page key (it is derived from the legacy page).
		const theirs = { ...structuredClone(doc.pages[0].value), title: 'Theirs' };
		repo.seed(PAGE, homeKey(doc), theirs);
		repo.seed(SITE, 'self', { $type: SITE, home: `at://${did}/${PAGE}/${homeKey(doc)}` });
		await expect(saveSite(doc, repo)).rejects.toMatchObject({ kind: 'conflict' });
		expect(repo.get(SITE, 'self')).toMatchObject({ home: `at://${did}/${PAGE}/${homeKey(doc)}` });
		expect(repo.get(PAGE, homeKey(doc))).toEqual(theirs);
		expect(repo.log.filter((call) => call.startsWith('putRecord'))).toEqual([]);
	});

	it('two tabs on a site that is not migrated: the second save writes nothing', async () => {
		const { repo, doc: tabA } = start();
		const tabB = docFromMigration(did, migrate({ did, cards, pages: [legacyPage] })!);
		(node(tabA, '3text').content as { text: string }).text = 'From tab A';
		await saveSite(tabA, repo);
		const key = homeKey(tabA);
		const page = structuredClone(repo.records.get(`${PAGE}/${key}`));
		const siteRecord = structuredClone(repo.records.get(`${SITE}/self`));
		repo.log = [];

		(node(tabB, '3text').content as { text: string }).text = 'From tab B';
		await expect(saveSite(tabB, repo)).rejects.toMatchObject({
			kind: 'conflict',
			message: expect.stringContaining('changed somewhere else')
		});
		expect(repo.records.get(`${PAGE}/${key}`)).toEqual(page);
		expect(repo.records.get(`${SITE}/self`)).toEqual(siteRecord);
		expect(repo.log.filter((call) => call.startsWith('putRecord'))).toEqual([]);
		expect(tabB.migrated).toBe(false);
		// Still refused on a repeat, and tab A goes on saving.
		await expect(saveSite(tabB, repo)).rejects.toMatchObject({ kind: 'conflict' });
		(node(tabA, '3text').content as { text: string }).text = 'From tab A, again';
		await saveSite(tabA, repo);
		expect(JSON.stringify(repo.get(PAGE, key))).toContain('From tab A, again');
	});

	it('an editor that missed the stored site (a failed read) cannot write over it', async () => {
		const { repo, doc: first } = start();
		(node(first, '3text').content as { text: string }).text = 'Edited and stored';
		await saveSite(first, repo);
		const key = homeKey(first);
		const page = structuredClone(repo.records.get(`${PAGE}/${key}`));

		// What a load gave when reading site/self failed and counted as "no site": the legacy
		// records, converted again. (The load now fails instead: load.server.test.ts.)
		const again = docFromMigration(did, migrate({ did, cards, pages: [legacyPage] })!);
		(node(again, '3text').content as { text: string }).text = 'Small edit';
		await expect(saveSite(again, repo)).rejects.toMatchObject({ kind: 'conflict' });
		expect(repo.records.get(`${PAGE}/${key}`)).toEqual(page);
	});

	it('a stored site whose page list was not read cannot wipe its home page', async () => {
		const { repo, doc: first } = start();
		await saveSite(first, repo);
		const key = homeKey(first);
		const page = structuredClone(repo.records.get(`${PAGE}/${key}`));

		// What a load gave when listRecords failed and counted as "no pages": the stored site
		// record, and an empty home page without a CID.
		const doc: EditorDoc = {
			did,
			migrated: true,
			site: structuredClone({
				cid: repo.records.get(`${SITE}/self`)!.cid,
				value: repo.get(SITE, 'self')!
			}),
			pages: [
				{
					rkey: key,
					key,
					cid: null,
					value: {
						$type: PAGE,
						site: `at://${did}/${SITE}/self`,
						path: '/',
						preset: 'bento',
						sections: []
					}
				}
			],
			todo: []
		};
		markStored(doc);
		repo.log = [];
		await expect(saveSite(doc, repo)).rejects.toMatchObject({ kind: 'conflict' });
		expect(repo.records.get(`${PAGE}/${key}`)).toEqual(page);
		// The page's CID is never looked up on a migrated site: no record is the only swap.
		expect(repo.log).toEqual([`putRecord ${PAGE}/${key}`]);
	});

	it('a save that cannot find out whether the site is migrated writes nothing', async () => {
		const { repo, doc } = start();
		repo.fail = (name) => name === `recordCid ${SITE}/self`;
		await expect(saveSite(doc, repo)).rejects.toMatchObject({ kind: 'write' });
		expect([...repo.records.keys()].filter((key) => key.startsWith('page.atmo'))).toEqual([]);
	});

	it.each([
		['a task', 'uploadBlob image/svg+xml'],
		['the page write', `putRecord ${PAGE}`],
		['the site write', `putRecord ${SITE}/self`]
	])(
		'a save that fails at %s leaves the site on legacy; a repeat completes it',
		async (_at, call) => {
			const { repo, doc } = start();
			const legacy = legacyOf(repo);
			repo.fail = (name) => name.startsWith(call);
			await expect(saveSite(doc, repo)).rejects.toThrow();
			// Not migrated: no site record, so the renderer keeps converting the legacy records.
			expect(repo.get(SITE, 'self')).toBeUndefined();
			expect(doc.migrated).toBe(false);

			repo.fail = () => false;
			await saveSite(doc, repo);
			expect(repo.get(SITE, 'self')).toBeDefined();
			expect(validateRecord(repo.get(PAGE, homeKey(doc)))).toEqual([]);
			expect(JSON.stringify(repo.get(PAGE, homeKey(doc)))).not.toContain('photo.png');
			expect(legacyOf(repo)).toBe(legacy);
		}
	);

	it('after a failed save and a reload, the same page key is overwritten', async () => {
		const { repo, doc } = start();
		repo.fail = (name) => name.startsWith(`putRecord ${SITE}`);
		await expect(saveSite(doc, repo)).rejects.toThrow();
		const left = repo.records.get(`${PAGE}/${homeKey(doc)}`)!.cid;
		repo.fail = () => false;

		// A new editor session: migrate() again, the same key, no CID known.
		const again = docFromMigration(did, migrate({ did, cards, pages: [legacyPage] })!);
		expect(homeKey(again)).toBe(homeKey(doc));
		(node(again, '3text').content as { text: string }).text = 'Second try';
		await saveSite(again, repo);
		expect(repo.records.get(`${PAGE}/${homeKey(doc)}`)!.cid).not.toBe(left);
		expect(JSON.stringify(repo.get(PAGE, homeKey(doc)))).toContain('Second try');
		expect(repo.get(SITE, 'self')).toBeDefined();
	});

	it('writes every page of a site with subpages before the site record', async () => {
		const { repo, doc } = site(
			[
				card('3a', 'text', { text: 'Home' }),
				card('3b', 'text', { text: 'More' }, { page: 'blento.more' })
			],
			{
				pages: [
					legacyPage,
					{ uri: `at://${did}/app.blento.page/blento.more`, value: { name: 'More' } }
				]
			}
		);
		await saveSite(doc, repo);
		const puts = repo.log.filter((call) => call.startsWith('putRecord'));
		expect(puts).toHaveLength(3);
		expect(puts.at(-1)).toBe(`putRecord ${SITE}/self`);
		expect(repo.get(PAGE, doc.pages[1].rkey)).toMatchObject({ path: '/more', title: 'More' });
	});

	it('refuses records over the budget, unsafe links and placeholder tiles, and writes nothing', async () => {
		for (const spoil of [
			(doc: EditorDoc) => {
				const grid = bentoGrids(doc.pages[0].value)[0];
				grid.children = Array.from({ length: 1001 }, (_, index) => ({
					...structuredClone(grid.children![0]),
					id: `n${index}`
				}));
			},
			(doc: EditorDoc) => {
				(node(doc, '3text').content as { text: string }).text = 'x'.repeat(500_001);
			},
			(doc: EditorDoc) => {
				node(doc, '3text').content = {
					$type: 'page.atmo.content#link',
					uri: 'javascript:alert(1)'
				};
			},
			(doc: EditorDoc) => {
				node(doc, '3text').fallback = { title: 'x', uri: 'data:text/html,<script>1</script>' };
			},
			(doc: EditorDoc) => {
				node(doc, '3text').content = { $type: 'page.atmo.content#embed', uri: 'vbscript:x' };
			},
			(doc: EditorDoc) => {
				node(doc, '3text').content = { $type: 'page.atmo.content#tile', uri: TILES.dino };
			},
			(doc: EditorDoc) => {
				doc.site.value.navigation = [{ label: 'x', uri: 'javascript:alert(1)' }];
			},
			(doc: EditorDoc) => {
				doc.pages[0].value.site = `at://did:plc:mallory/${SITE}/self`;
			},
			(doc: EditorDoc) => {
				sectionsOf(doc.pages[0].value).push({ id: '3text', kind: 'leaf' } as AnyNode);
			}
		]) {
			const { repo, doc } = start();
			spoil(doc);
			await expect(saveSite(doc, repo)).rejects.toMatchObject({ kind: 'invalid' });
			expect([...repo.records.keys()].filter((key) => key.startsWith('page.atmo'))).toEqual([]);
		}
	});

	it('an edit made while the save is writing stays unsaved and goes out with the next save', async () => {
		const { repo, doc } = start();
		await saveSite(doc, repo);
		const key = homeKey(doc);
		const text = () => node(doc, '3text').content as { text: string };
		text().text = 'Edit one';
		// The page is written slowly; the text is edited again meanwhile.
		const put = repo.putRecord.bind(repo);
		repo.putRecord = async (input) => {
			const result = await put(input);
			if (input.collection === PAGE) text().text = 'Typed during the save';
			return result;
		};
		await saveSite(doc, repo);
		expect(JSON.stringify(repo.get(PAGE, key))).toContain('Edit one');
		// The editor sees it as unsaved.
		expect(hasUnsent(doc)).toBe(true);
		repo.putRecord = put;
		expect((await saveSite(doc, repo)).written).toEqual([`at://${did}/${PAGE}/${key}`]);
		expect(JSON.stringify(repo.get(PAGE, key))).toContain('Typed during the save');
		expect((await saveSite(doc, repo)).written).toEqual([]);
		expect(hasUnsent(doc)).toBe(false);
	});

	it('only writes pages that changed on a stored site', async () => {
		const { repo, doc } = site(
			[
				card('3a', 'text', { text: 'Home' }),
				card('3b', 'text', { text: 'More' }, { page: 'blento.more' })
			],
			{ pages: [legacyPage] }
		);
		await saveSite(doc, repo);
		// As after a reload: the records come with their CIDs.
		const reloaded: EditorDoc = structuredClone(doc);
		markStored(reloaded);
		repo.log = [];
		(node(reloaded, '3a').content as { text: string }).text = 'Home, edited';
		await saveSite(reloaded, repo);
		expect(repo.log).toEqual([`putRecord ${PAGE}/${homeKey(doc)}`]);
	});

	it('a change of the look writes only the site record, and only its theme changed', async () => {
		const { repo, doc } = site(
			[
				card('3a', 'text', { text: 'Home' }),
				card('3b', 'text', { text: 'More' }, { page: 'blento.more' })
			],
			{ pages: [legacyPage] }
		);
		await saveSite(doc, repo);
		const reloaded: EditorDoc = structuredClone(doc);
		markStored(reloaded);
		const before = structuredClone(repo.get(SITE, 'self')) as Record<string, unknown>;
		repo.log = [];
		setPreset(reloaded, 'playful-1');
		setColor(reloaded, 'accent', 'violet');
		setScheme(reloaded, 'dark');
		await saveSite(reloaded, repo);
		expect(repo.log).toEqual([`putRecord ${SITE}/self`]);
		const after = repo.get(SITE, 'self') as Record<string, unknown>;
		const { theme: _t1, updatedAt: _u1, ...rest } = after;
		const { theme: _t2, updatedAt: _u2, ...restBefore } = before;
		expect(rest).toEqual(restBefore);
		expect(after.theme).toMatchObject({
			preset: 'playful-1',
			scheme: 'dark',
			accent: { name: 'violet' },
			// The legacy base colour is kept.
			base: (before.theme as { base: unknown }).base,
			bodyFont: { family: 'Nunito', generic: 'rounded' },
			cardRadius: 'full',
			surface: 'elevated'
		});
		expect(validateRecord(after)).toEqual([]);
	});
});

describe('checks', () => {
	it('accepts only safe link schemes', () => {
		for (const uri of [
			'https://a.example/',
			'http://a.example/',
			'mailto:a@b.example',
			'tel:+123'
		]) {
			expect(isSafeUri(uri)).toBe(true);
		}
		for (const uri of [
			'javascript:alert(1)',
			' JaVaScRiPt:alert(1)',
			'java\nscript:alert(1)',
			'data:text/html,x',
			'data:text/vcard,x',
			'vbscript:x',
			'file:///etc/passwd',
			'blob:https://a.example/x',
			'intent://x',
			'at://did:plc:a/page.atmo.page/3k',
			'//host/path',
			'',
			7
		]) {
			expect(isSafeUri(uri), String(uri)).toBe(false);
		}
		expect(isSafeUri('data:text/vcard;charset=utf-8,BEGIN', { vcard: true })).toBe(true);
		expect(isSafeUri('at://did:plc:a/page.atmo.page/3k', { at: true })).toBe(true);
	});

	it('lets a link keep an app link, and nothing more', () => {
		expect(isSafeUri('bitchat://geohash/c23nbgc')).toBe(false);
		expect(isSafeUri('bitchat://geohash/c23nbgc', { app: true })).toBe(true);
		for (const uri of [
			'javascript:alert(1)',
			'JaVaScRiPt:alert(1)',
			' javascript:alert(1)',
			'\tjavascript:alert(1)',
			'java\tscript:alert(1)',
			'javascript%3Aalert(1)',
			'data:text/html,x',
			'vbscript:x',
			'file:///etc/passwd',
			'blob:https://a.example/x',
			// Stored only exactly as `migrate()` keeps it: no whitespace or control characters.
			' bitchat://geohash/c23nbgc',
			'bitchat://geo\nhash'
		]) {
			expect(isSafeUri(uri, { app: true }), uri).toBe(false);
		}
		const page = (uri: string) => ({
			$type: 'page.atmo.page',
			site: `at://${did}/page.atmo.site/self`,
			path: '/',
			sections: [
				{
					id: 'grid',
					kind: 'container',
					layout: { $type: 'page.atmo.layout#flow' },
					children: [{ id: 'a', kind: 'leaf', content: { $type: 'page.atmo.content#link', uri } }]
				}
			]
		});
		expect(pageIssues(page('bitchat://geohash/c23nbgc'), did)).toEqual([]);
		expect(pageIssues(page('JaVaScRiPt:alert(1)'), did)).not.toEqual([]);
	});

	it('accepts drawings and plain SVGs, refuses anything active', () => {
		expect(isSafeSvg(SVG)).toBe(true);
		expect(isSafeSvg('<svg><use href="#a"/><path fill="url(#g)"/></svg>')).toBe(true);
		// Prefixed elements as such are fine (what editors write), as are other namespaces.
		expect(
			isSafeSvg(
				'<svg xmlns="http://www.w3.org/2000/svg" xmlns:svg="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" xmlns:inkscape="http://www.inkscape.org/namespaces/inkscape"><svg:g inkscape:label="a"><svg:use xlink:href="#a"/></svg:g></svg>'
			)
		).toBe(true);
		for (const svg of [
			HOSTILE_SVG,
			'<svg><script>alert(1)</script></svg>',
			'<svg><a href="javascript:alert(1)">x</a></svg>',
			'<svg><a xlink:href="java&#x09;script:alert(1)">x</a></svg>',
			'<svg><image href="https://tracker.example/pixel.png"/></svg>',
			'<svg><foreignObject><iframe src="x"/></foreignObject></svg>',
			'<svg><style>@import url(https://x.example/a.css);</style></svg>',
			'<svg><rect fill="url(https://x.example/a.svg#p)"/></svg>',
			'<svg><set attributeName="href" to="javascript:alert(1)"/></svg>',
			'<svg onclick = "x()"></svg>',
			// Namespace prefixes: these are the same elements.
			'<svg xmlns="http://www.w3.org/2000/svg" xmlns:s="http://www.w3.org/2000/svg"><s:script>alert(1)</s:script></svg>',
			'<svg xmlns="http://www.w3.org/2000/svg" xmlns:h="http://www.w3.org/1999/xhtml"><h:iframe src="x"/></svg>',
			'<svg xmlns:any.pre-fix_1="http://www.w3.org/2000/svg"><any.pre-fix_1:foreignObject/></svg>',
			'<svg xmlns:é="http://www.w3.org/2000/svg"><é:script/></svg>',
			'<svg xmlns:s="http://www.w3.org/2000/svg"><s:animateTransform/></svg>',
			// XHTML under a prefix or as the default, also with the namespace spelled in references.
			'<svg xmlns:h="http://www.w3.org/1999/xhtml"><h:img src="https://tracker.example/p.png"/></svg>',
			"<svg xmlns:h = 'http://www.w3.org/1999/xhtm&#x6c;'><h:body>x</h:body></svg>",
			'<svg><div xmlns="http://www.w3.org/1999/xhtm&#108;">x</div></svg>',
			'<!DOCTYPE svg [<!ENTITY x "y">]><svg>&x;</svg>',
			'<html><body>not svg</body></html>'
		]) {
			expect(isSafeSvg(svg), svg).toBe(false);
		}
	});

	it('re-types a blob by its bytes only', () => {
		expect(prepareCopy(PNG, 'image')).toEqual({ bytes: PNG, mimeType: 'image/png' });
		expect(prepareCopy(text('<html><script>1</script></html>'), 'image')).toEqual({
			refused: 'unsupported'
		});
		expect(prepareCopy(text(HOSTILE_SVG), 'image')).toEqual({ refused: 'unsafe' });
		expect(prepareCopy(PNG, 'video')).toEqual({ refused: 'unsupported' });
		expect(prepareCopy(MP4, 'video')).toEqual({ bytes: MP4, mimeType: 'video/mp4' });
		expect(prepareCopy(new Uint8Array(0), 'image')).toEqual({ refused: 'missing' });
	});

	it('the server refuses what the browser should never send', () => {
		const { doc } = site([card('3text', 'text', { text: 'Hello' })]);
		const page = doc.pages[0];
		const ok = { allowed: true, did, collection: PAGE, rkey: page.rkey, record: page.value };
		expect(atmoWriteRefusal(ok)).toBeNull();
		expect(atmoWriteRefusal({ ...ok, allowed: false })).toMatchObject({ status: 403 });
		expect(atmoWriteRefusal({ ...ok, rkey: 'self' })).toMatchObject({ status: 400 });
		expect(
			atmoWriteRefusal({ ...ok, collection: SITE, rkey: 'other', record: doc.site.value })
		).toMatchObject({ status: 400 });
		expect(atmoWriteRefusal({ ...ok, record: { ...page.value, sections: 'nope' } })).toMatchObject({
			status: 400
		});
		expect(atmoWriteRefusal({ ...ok, did: 'did:plc:mallory' })).toMatchObject({ status: 400 });
		expect(
			atmoWriteRefusal({ ...ok, collection: SITE, rkey: 'self', record: doc.site.value })
		).toBeNull();
		expect(pageIssues(page.value, did)).toEqual([]);
		expect(siteIssues(doc.site.value, did)).toEqual([]);
	});

	it('the server refuses placeholder tiles', () => {
		const { doc } = site([card('3text', 'text', { text: 'Hello' })]);
		node(doc, '3text').content = { $type: 'page.atmo.content#tile', uri: TILES.dino };
		const page = doc.pages[0];
		// The format accepts the record; only Blento's `forbiddenRecords` refuses it.
		expect(pageIssues(page.value, did)).toEqual([]);
		expect(
			atmoWriteRefusal({
				allowed: true,
				did,
				collection: PAGE,
				rkey: page.rkey,
				record: page.value
			})
		).toMatchObject({ status: 400, message: expect.stringContaining('must not write') });
	});

	it('the save refuses placeholder tiles before writing anything', async () => {
		const { repo, doc } = site([card('3text', 'text', { text: 'Hello' })]);
		node(doc, '3text').content = { $type: 'page.atmo.content#tile', uri: TILES.tetris };
		expect(pageIssues(doc.pages[0].value, did)).toEqual([]);
		const error = await saveSite(doc, repo).catch((caught: unknown) => caught);
		expect(error).toMatchObject({ kind: 'invalid' });
		expect((error as WriteError).details.join('\n')).toContain('must not write');
		expect([...repo.records.keys()].filter((key) => key.startsWith('page.atmo'))).toEqual([]);
	});
});
