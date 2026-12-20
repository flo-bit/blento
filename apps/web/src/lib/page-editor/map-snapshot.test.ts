import { resolveObjectURL } from 'node:buffer';
import { it, expect, vi } from 'vitest';
import { render } from 'svelte/server';
import { validateRecord } from '@atmo-dev/kit/page';
import { blankDocument, FakeRepo } from '@atmo-dev/kit/page-editor/core';
import { withoutGlobalFetch } from '@atmo-dev/kit/page-sources';
import { PAGE_HOST } from '../page/context.ts';
import { cameraKey, snapshotField, snapshotOf } from '../page/cards/atlas/snapshot.ts';
import { VIEWS } from '../page/cards/views.ts';
import { leafOf } from './bridge.ts';
import { openEditor } from './document.ts';
import { draftImages } from './drafts.ts';
import { EditorState } from './editor.svelte.ts';
import { elementOf } from './registry.ts';
import { captureMap, type MapCapture } from './map-snapshot.svelte.ts';

const did = 'did:plc:aaaaaaaaaaaaaaaaaaaaaaaa';
const pin = { lat: '52.517', lon: '13.39', zoom: 11, name: 'Berlin' };
const png = new Blob(
	[
		Uint8Array.from(
			atob(
				'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII='
			),
			(c) => c.charCodeAt(0)
		)
	],
	{ type: 'image/png' }
);
const mapCapture = { key: cameraKey({ ...pin, watercolor: true }), blob: png };

function setup() {
	const repo = new FakeRepo(did);
	const doc = blankDocument(did, '3lcqwrgw7yy22');
	const ed = new EditorState(openEditor(repo.host(), doc), async () => doc);
	ed.start('bento');
	const added = ed.addElement(elementOf('mapLocation')!, { ...pin, mapCapture });
	if ('error' in added) throw Error(added.error);
	const node = () => ed.find(added.id)!.node;
	const data = () =>
		leafOf(node(), ed.doc, undefined, undefined, false, ed.page.value.theme)!.item.cardData;
	return { repo, ed, node, data };
}

async function html(settings: Record<string, unknown>, editing = false) {
	const { result, attempts } = await withoutGlobalFetch(() =>
		render(VIEWS.mapLocation, {
			props: { node: { id: 'n', kind: 'leaf' }, data: { settings }, live: undefined, editing },
			context: new Map([
				[
					PAGE_HOST,
					{
						did,
						blobUrl: (_did: string, blob: { ref: { $link: string } }) =>
							`https://cdn.example/${blob.ref.$link}`
					}
				]
			])
		})
	);
	expect(attempts).toEqual([]);
	return result.body;
}

it('round trips a draft upload, label and location through Kit and renders an attributed image in HTML', async ({
	onTestFinished
}) => {
	const local = vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
		const file = resolveObjectURL(String(input));
		if (!file) throw new Error('Local images only');
		return new Response(await file.arrayBuffer(), { headers: { 'Content-Type': file.type } });
	});
	onTestFinished(() => {
		local.mockRestore();
	});
	const { repo, ed, node, data } = setup();
	const task = ed.doc.tasks[0];
	expect(task).toMatchObject({ kind: 'uploadImage', field: snapshotField });
	expect(repo.blobs.size).toBe(0);
	const packed = await draftImages().pack(ed.doc);
	const draft = draftImages().unpack(packed) as typeof ed.doc;
	const renewed = leafOf(node(), draft, undefined, undefined)!.item.cardData.mapSnapshot.image;
	expect(renewed).not.toBe(data().mapSnapshot.image);
	expect(await (await fetch(renewed)).arrayBuffer()).toEqual(await png.arrayBuffer());
	URL.revokeObjectURL(renewed);
	ed.setLabel(node(), 'Home');
	ed.setCardColor(node(), 'accent');
	ed.undo();
	ed.undo();
	expect(ed.doc.tasks).toEqual([task]);
	ed.redo();
	ed.redo();
	expect(ed.editCard(node(), { ...pin, linkToGoogleMaps: true })).toBeUndefined();
	expect(ed.doc.tasks).toEqual([task]);
	expect((await ed.core.save()).error).toBeFalsy();
	expect(repo.blobs.size).toBe(1);
	const saved = repo.get('page.atmo.page', ed.open)!;
	expect(validateRecord(saved)).toEqual([]);
	expect(JSON.stringify(saved)).not.toContain('blob:');
	expect(node().content).toMatchObject({
		$type: 'page.atmo.content#location',
		latitude: pin.lat,
		longitude: pin.lon,
		zoom: 11,
		openInMaps: true
	});
	const image = data().mapSnapshot.image;
	expect(image).toMatchObject({ $type: 'blob', mimeType: 'image/png', size: png.size });
	expect(repo.blobs.has(image.ref.$link)).toBe(true);
	expect(JSON.stringify(saved)).toContain(image.ref.$link);
	const output = await html(data());
	const settings = { ...data(), linkToGoogleMaps: false };
	await expect(JSON.stringify({ settings, body: await html(settings) })).toMatchFileSnapshot(
		'./__snapshots__/map-hydrate.snap'
	);
	expect(output).toContain(`src="https://cdn.example/${image.ref.$link}"`);
	expect(output).toContain('data-map-credits');
	expect(output).toContain('https://maps.google.com/maps?q=52.517%2C13.39');
	expect(output).not.toMatch(/Berlin|Expand map|<canvas|tiles.openfreemap/);
	expect(await html(data(), true)).not.toMatch(/maps.google|Expand map/);
	ed.mapSnapshots.dispose();
});

it('only displays a snapshot for the current coordinates, zoom and resolved style', async () => {
	const { ed, node, data } = setup();
	const original = data();
	const output = await html(original);
	expect(output).toContain('data-map-snapshot');
	expect(output).toContain('Expand map');
	expect(output.match(/Berlin/g)).toHaveLength(1);
	for (const patch of [{ lat: '52.51' }, { lon: '13.38' }, { zoom: 12 }, { look: 'standard' }]) {
		expect(await html({ ...original, ...patch })).not.toContain('data-map-snapshot');
	}
	ed.setDefaultLook('site', 'mapLocation', 'standard');
	expect(await html(data())).not.toContain('data-map-snapshot');
	ed.setDefaultLook('page', 'mapLocation', 'watercolor');
	expect(await html(data())).toContain('data-map-snapshot');
	ed.setLook(node(), 'auto');
	expect(await html(data())).not.toContain('data-map-snapshot');
	ed.undo();
	expect(data().mapSnapshot).toEqual(original.mapSnapshot);
	ed.mapSnapshots.dispose();
});

it('swaps just the map upload with the pin in one undo step and rejects stale results', async () => {
	const { ed, node, data, repo } = setup();
	const before = node();
	const first = data().mapSnapshot;
	const moved = { ...pin, zoom: 12, look: 'standard' };
	const second = { ...mapCapture, key: cameraKey({ ...moved, watercolor: false }) };
	expect(ed.editCard(node(), { ...moved, mapCapture: second })).toBeUndefined();
	expect(data().mapSnapshot.image).not.toEqual(first.image);
	expect(ed.doc.tasks).toHaveLength(1);
	expect(ed.editCard(before, { ...pin, mapCapture })).toBeTruthy();
	expect(data()).toMatchObject(moved);
	ed.undo();
	expect(data()).toMatchObject({ ...pin, mapSnapshot: first });
	ed.redo();
	expect(data()).toMatchObject({ ...moved, mapSnapshot: { key: second.key } });
	expect(ed.editCard(node(), { ...pin, lon: '13.405', mapCapture: second })).toBeUndefined();
	expect(ed.doc.tasks).toHaveLength(0);
	expect(data().mapSnapshot).toBeUndefined();
	expect(await html(data())).toContain('Expand map');
	expect((await ed.core.save()).error).toBeFalsy();
	expect(repo.blobs.size).toBe(0);
	expect(node().content).toMatchObject({ longitude: '13.405' });
	ed.mapSnapshots.dispose();
});

function delayCapture() {
	let release!: (blob: Blob) => void;
	const pixels = new Promise<Blob>((resolve) => (release = resolve));
	const capture = vi.fn(() => pixels);
	vi.doMock('./map-capture.ts', () => ({ capture }));
	return { capture, release: () => release(png) };
}

it('publishes the accepted pin before delayed pixels, even on an otherwise clean page', async ({
	onTestFinished
}) => {
	const { repo, ed, node, data } = setup();
	const { capture, release } = delayCapture();
	onTestFinished(() => {
		vi.doUnmock('./map-capture.ts');
		ed.mapSnapshots.dispose();
	});
	// Start without a pending upload, as on a legacy page.
	ed.editCard(node(), { ...pin, zoom: 10 });
	await ed.save();
	expect(ed.dirty).toBe(false);
	const original = node();
	const moved = { ...pin, lat: '48.86', lon: '2.35', zoom: 12, name: 'Paris' };
	const submit = vi.fn((mapCapture?: MapCapture) => {
		expect(ed.editCard(original, { ...moved, mapCapture })).toBeUndefined();
	});
	ed.mapSnapshots.prepare({ ...moved, watercolor: true }, submit);
	await vi.waitFor(() => expect(capture).toHaveBeenCalledOnce());
	expect(ed.dirty).toBe(true);
	await ed.save();
	expect(submit).toHaveBeenCalledWith(undefined);
	const saved = repo.get('page.atmo.page', ed.open) as typeof ed.page.value;
	const savedMap = saved.sections
		?.flatMap((section) => section.children ?? [])
		.find((child) => child.id === original.id);
	expect(savedMap?.content).toMatchObject({
		latitude: moved.lat,
		longitude: moved.lon,
		zoom: moved.zoom
	});
	expect(node()).not.toBe(original);
	release();
	await vi.dynamicImportSettled();
	expect(submit).toHaveBeenCalledOnce();
	expect(data()).toMatchObject(moved);
	expect(ed.dirty).toBe(false);
	expect(ed.doc.tasks).toEqual([]);
});

it('undo consumes the accepted edit once and late capture cannot resurrect a removed map', async ({
	onTestFinished
}) => {
	const { ed, node, data } = setup();
	const { capture, release } = delayCapture();
	onTestFinished(() => {
		vi.doUnmock('./map-capture.ts');
		ed.mapSnapshots.dispose();
	});
	const id = node().id;
	const moved = { ...pin, zoom: 13 };
	const submit = vi.fn(() => ed.editCard(node(), moved));
	ed.mapSnapshots.prepare({ ...moved, watercolor: true }, submit);
	await vi.waitFor(() => expect(capture).toHaveBeenCalledOnce());
	ed.undo();
	expect(data()).toMatchObject({ ...pin, mapSnapshot: { key: mapCapture.key } });
	ed.redo();
	expect(data()).toMatchObject(moved);
	ed.remove(id);
	release();
	await vi.dynamicImportSettled();
	expect(submit).toHaveBeenCalledOnce();
	expect(ed.find(id)).toBeFalsy();
	expect(ed.doc.tasks).toEqual([]);
});

it('ignores malformed snapshots and never accepts a remote or draft URL from the record', () => {
	const key = mapCapture.key;
	for (const image of [
		'https://unrelated.example/map',
		'blob:expired',
		{ $type: 'blob' },
		{ $type: 'blob', mimeType: 'image/svg+xml', size: 32, ref: { $link: `b${'a'.repeat(58)}` } },
		{
			$type: 'blob',
			mimeType: 'image/png',
			size: 32,
			ref: { $link: `b${'a'.repeat(58)}` },
			objectUrl: 'https://unrelated.example/map'
		}
	])
		expect(snapshotOf({ mapSnapshot: { key, media: { image } } })).toBeUndefined();
});

it('falls back after a bounded wait even if loading the renderer never finishes', async () => {
	vi.useFakeTimers();
	vi.doMock('./map-capture.ts', () => ({ capture: () => new Promise(() => {}) }));
	try {
		const promise = captureMap({ ...pin, watercolor: false }, new AbortController().signal);
		await vi.advanceTimersByTimeAsync(8100);
		expect(await promise).toBeUndefined();
	} finally {
		vi.doUnmock('./map-capture.ts');
		vi.useRealTimers();
	}
});
