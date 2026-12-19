import { afterEach, expect, it, vi } from 'vitest';
import { blankDocument, FakeRepo } from '@atmo-dev/kit/page-editor/core';
import { PET_COLLECTION } from '../page/cards/atmochi/pet.ts';
import { availableContent } from './available-content.ts';
import { openEditor } from './document.ts';
import { EditorState } from './editor.svelte.ts';
import { newGuest } from './guest.ts';
import { integrationEntries, isSourceElement } from './integrations.ts';
import { elements, familyOf } from './registry.ts';

const did = 'did:plc:aaaaaaaaaaaaaaaaaaaaaaaa';
const other = 'did:plc:bbbbbbbbbbbbbbbbbbbbbbbb';
const pds = 'https://pds.example.com';
const cid = 'bafyreie5737gdxlw5i64vzichcalba3z2v5n6icifvx5xytvske7mr3hpm';
const sprite = 'actor.rpg.sprite';
const blog = 'site.standard.publication';
const bufo = 'io.zzstoatzz.status.record';
const post = 'app.bsky.feed.post';
const signal = () => new AbortController().signal;

function editor(guest = false) {
	const doc = guest ? newGuest() : blankDocument(did, '3lcqwrgw7yy22');
	const ed = new EditorState(openEditor(new FakeRepo(doc.did).host(), doc), async () => doc);
	if (!guest) {
		ed.publications = vi.fn(async () => []);
		ed.ownerPds = () => pds;
	}
	return ed;
}

const describe = (collections: string[], owner = did) =>
	Response.json({
		did: owner,
		handle: 'alice.example.com',
		didDoc: {},
		handleIsCorrect: true,
		collections
	});
const record = (collection: string, value: object, key = 'self', owner = did) => ({
	uri: `at://${owner}/${collection}/${key}`,
	cid,
	value: { $type: collection, ...value }
});
function offline() {
	const request = vi.fn<typeof fetch>();
	vi.stubGlobal('fetch', request);
	return request;
}
afterEach(() => vi.unstubAllGlobals());

it('never looks up a guest, a signed-out editor, an untrusted endpoint or a cancelled picker', async () => {
	const request = offline();
	const ed = editor();
	await expect(availableContent(editor(true), signal())).resolves.toEqual([]);
	await expect(availableContent(ed, AbortSignal.abort())).resolves.toEqual([]);
	for (const endpoint of [
		undefined,
		'http://localhost',
		'https://private.local',
		`${pds}/foo?key=private`
	]) {
		ed.ownerPds = () => endpoint;
		await expect(availableContent(ed, signal())).resolves.toEqual([]);
	}
	ed.ownerPds = () => pds;
	ed.publications = undefined;
	await expect(availableContent(ed, signal())).resolves.toEqual([]);
	expect(request).not.toHaveBeenCalled();
});

it('uses one anonymous read of the owner to identify exact, selectable tiles without changing the draft', async () => {
	const ed = editor();
	const before = ed.doc;
	const request = offline().mockResolvedValueOnce(
		describe([
			'site.standard.document',
			blog,
			post,
			'social.grain.gallery',
			'community.lexicon.calendar.event',
			'fm.teal.alpha.feed.play',
			'app.rocksky.scrobble',
			'place.stream.livestream',
			'network.cosmik.collection',
			'at.margin.bookmark',
			'at.margin.annotation',
			'at.margin.highlight',
			'social.popfeed.feed.review',
			'dev.npmx.feed.like',
			'xyz.statusphere.status',
			bufo
		])
	);
	const ids = await availableContent(ed, signal());
	expect(ids).toEqual([
		'app-articles',
		'app-bluesky',
		'app-grain',
		'app-events',
		'recentTealFMPlays',
		'recentRockskyPlays',
		'latestLivestream',
		'sembleCollection',
		'margin',
		'recentPopfeedReviews',
		'npmxLikes',
		'status',
		'atprotocollections'
	]);
	const apps = integrationEntries({
		kind: 'standalone',
		feeds: true,
		accepts: () => true,
		hasOwner: true
	});
	const keys = new Set([
		...apps.map((app) => `app-${app.id}`),
		...elements.filter((e) => !isSourceElement(e)).map(familyOf)
	]);
	for (const id of [...ids, 'atmochiPet', 'rpgActor']) expect(keys.has(id), id).toBe(true);
	expect(request).toHaveBeenCalledTimes(1);
	const [url, options] = request.mock.calls[0];
	expect(String(url)).toBe(
		`${pds}/xrpc/com.atproto.repo.describeRepo?repo=${encodeURIComponent(did)}`
	);
	expect(options).toMatchObject({
		credentials: 'omit',
		referrerPolicy: 'no-referrer',
		redirect: 'manual',
		cache: 'no-store'
	});
	expect(options?.method ?? 'GET').toBe('GET');
	expect(ed.publications).not.toHaveBeenCalled();
	expect(ed.doc).toBe(before);
});

it('suggests teal.fm plays for an account that only has the renamed collection', async () => {
	offline().mockResolvedValueOnce(describe(['fm.teal.feed.play']));
	expect(await availableContent(editor(), signal())).toContain('recentTealFMPlays');
});

it('keeps standalone documents and an active Bufo distinct from a Statusphere match', async () => {
	const request = offline()
		.mockResolvedValueOnce(describe(['site.standard.document', bufo]))
		.mockResolvedValueOnce(Response.json({ records: [record(bufo, { emoji: '🐸' })] }));
	const ids = await availableContent(editor(), signal());
	expect(ids).toEqual(['app-articles', 'atprotocollections', 'bufoStatus']);
	expect(request).toHaveBeenCalledTimes(2);
	expect(new URL(String(request.mock.calls[1][0])).searchParams.get('collection')).toBe(bufo);
});

it('checks only the announced self records, publications without articles and expiring statuses', async () => {
	const request = offline().mockResolvedValueOnce(describe([PET_COLLECTION, sprite, blog, bufo]));
	request.mockImplementation(async (input) => {
		const url = new URL(String(input));
		switch (url.searchParams.get('collection')) {
			case PET_COLLECTION:
				return Response.json(record(PET_COLLECTION, { name: 'Bean', inventory: ['secret'] }));
			case sprite:
				return Response.json(
					record(sprite, {
						spriteSheet: { ref: { $link: cid } },
						rows: 4,
						columns: 4,
						frameWidth: 32,
						frameHeight: 32
					})
				);
			case blog:
				return Response.json({
					records: [
						record(blog, {}, 'blento.self'),
						record(blog, { name: 'Notes', url: 'https://notes.example.com' }, 'notes')
					],
					cursor: 'ignored'
				});
			default:
				return Response.json({ records: [record(bufo, { emoji: '🐸' })] });
		}
	});
	await expect(availableContent(editor(), signal())).resolves.toEqual([
		'atprotocollections',
		'atmochiPet',
		'rpgActor',
		'app-articles',
		'bufoStatus'
	]);
	expect(request).toHaveBeenCalledTimes(5);
	for (const [input, init] of request.mock.calls.slice(1)) {
		const url = new URL(String(input));
		expect(url.origin).toBe(pds);
		expect(url.searchParams.get('repo')).toBe(did);
		expect(init?.method ?? 'GET').toBe('GET');
		if (url.pathname.endsWith('.getRecord')) expect(url.searchParams.get('rkey')).toBe('self');
		else expect(Number(url.searchParams.get('limit'))).toBeLessThanOrEqual(10);
	}
});

it('does not infer content from profiles, related collections, an old home page, expired or unusable records', async () => {
	const request = offline().mockResolvedValueOnce(
		describe([
			'app.bsky.actor.profile',
			'app.bsky.feed.like',
			'social.grain.photo',
			'fm.teal.alpha.actor.profile',
			'app.rocksky.actor.profile',
			'site.standard.graph.subscription',
			'network.cosmik.card',
			'community.lexicon.calendar.rsvp',
			PET_COLLECTION,
			sprite,
			blog,
			bufo
		])
	);
	request.mockImplementation(async (input) => {
		switch (new URL(String(input)).searchParams.get('collection')) {
			case PET_COLLECTION:
				return Response.json(record(PET_COLLECTION, { name: 'Not mine' }, 'self', other));
			case sprite:
				return Response.json(record(sprite, { rows: 0 }));
			case blog:
				return Response.json({
					records: [
						record(blog, { url: 'https://alice.example.com' }, 'blento.self'),
						record(blog, {}, 'broken')
					]
				});
			default:
				return Response.json({
					records: [record(bufo, { emoji: '🐸', expires: '2000-01-01T00:00:00Z' })]
				});
		}
	});
	await expect(availableContent(editor(), signal())).resolves.toEqual(['atprotocollections']);
});

it('keeps independent matches on partial failure, never reusing an old success', async () => {
	const ed = editor();
	const request = offline()
		.mockResolvedValueOnce(describe([post, PET_COLLECTION]))
		.mockResolvedValueOnce(new Response(null, { status: 404 }))
		.mockResolvedValueOnce(describe([]))
		.mockResolvedValueOnce(describe([post], other))
		.mockResolvedValueOnce(describe(['bad collection', post]))
		.mockRejectedValueOnce(new Error('offline'));
	await expect(availableContent(ed, signal())).resolves.toEqual([
		'app-bluesky',
		'atprotocollections'
	]);
	for (let i = 0; i < 4; i++) await expect(availableContent(ed, signal())).resolves.toEqual([]);
	expect(request).toHaveBeenCalledTimes(6);
});

it('drops even confirmed matches when the account changes during follow-up reads', async () => {
	const ed = editor();
	const request = offline().mockResolvedValueOnce(describe([post, PET_COLLECTION]));
	request.mockImplementationOnce(async () => {
		ed.publications = undefined;
		return Response.json(record(PET_COLLECTION, { name: 'Bean' }));
	});
	await expect(availableContent(ed, signal())).resolves.toEqual([]);
	expect(request).toHaveBeenCalledTimes(2);
});

it.each(['abort', 'switch', 'sign out'])(
	'discards a late reply on %s and starts no more requests',
	async (change) => {
		const ed = editor();
		const controller = new AbortController();
		const started = Promise.withResolvers<void>();
		const late = Promise.withResolvers<Response>();
		const request = offline().mockImplementationOnce(() => {
			started.resolve();
			return late.promise;
		});
		const result = availableContent(ed, controller.signal);
		await started.promise;
		if (change === 'abort') {
			controller.abort();
			expect(request.mock.calls[0][1]?.signal?.aborted).toBe(true);
		} else if (change === 'switch') {
			vi.spyOn(ed, 'did', 'get').mockReturnValue(other);
		} else ed.ownerPds = () => undefined;
		late.resolve(describe([post, PET_COLLECTION]));
		await expect(result).resolves.toEqual([]);
		expect(request).toHaveBeenCalledTimes(1);
	}
);
