import { readFileSync } from 'node:fs';
import { stripTypeScriptTypes } from 'node:module';
import { test, expect } from '@playwright/test';

// Real IndexedDB and structured cloning, without an app server, login or network.
const source = stripTypeScriptTypes(
	readFileSync(new URL('../src/lib/page-editor/drafts.ts', import.meta.url), 'utf8')
);
type StorageModule = typeof import('../src/lib/page-editor/drafts.ts');
const keys = {
	module: '/drafts.js',
	index: 'page.atmo.draft:did:plc:test:index',
	page: 'page.atmo.draft:did:plc:test:page:home',
	site: 'page.atmo.draft:did:plc:test:site:self'
};

test.beforeEach(async ({ page }) => {
	await page.route('**/*', (route) =>
		route.request().url().endsWith(keys.module)
			? route.fulfill({ contentType: 'text/javascript', body: source })
			: route.fulfill({ contentType: 'text/html', body: '<!doctype html>' })
	);
	await page.goto('https://drafts.invalid/');
});

test('onboarding reserves one base, respects an existing owner draft and rejects foreign data', async ({
	page
}) => {
	const result = await page.evaluate(async (k) => {
		const { startingPoint, clearStartingPoint, idbDrafts }: StorageModule = await import(k.module);
		const did = 'did:plc:test';
		const point = (rkey: string) =>
			({
				doc: {
					did,
					origin: 'blank',
					site: { cid: null, value: { home: `at://${did}/page.atmo.page/${rkey}` } },
					pages: [{ rkey, cid: null, value: { site: `at://${did}/page.atmo.site/self` } }],
					tasks: [],
					deleted: []
				}
			}) as unknown as import('../src/lib/page-editor/drafts.ts').StartingPoint;
		const [a, b] = await Promise.all([
			startingPoint(did, point('a')),
			startingPoint(did, point('b'))
		]);
		const foreign = await startingPoint('did:plc:other', point('wrong')).then(
			() => false,
			() => true
		);
		const before = (await startingPoint(did)).base;
		await clearStartingPoint(did);
		const drafts = idbDrafts();
		await drafts.get(k.index);
		await drafts.set(k.page, { revision: 'owner', did });
		const after = await startingPoint(did, point('c'));
		return {
			same: a.base?.doc.pages[0].rkey === b.base?.doc.pages[0].rkey,
			foreign,
			before: !!before,
			existing: after.existing,
			replaced: !!after.base,
			owner: await drafts.get(k.page)
		};
	}, keys);
	expect(result).toEqual({
		same: true,
		foreign: true,
		before: true,
		existing: true,
		replaced: false,
		owner: { revision: 'owner', did: 'did:plc:test' }
	});
});

test('a stale flush cannot adopt, overwrite or unlist another tab’s new upload', async ({
	page
}) => {
	const result = await page.evaluate(async (k) => {
		const { idbDrafts }: StorageModule = await import(k.module);
		let conflicts = 0;
		const a = idbDrafts();
		const b = idbDrafts(undefined, () => conflicts++);
		await Promise.all([a.get(k.index), b.get(k.index)]);
		const url = URL.createObjectURL(new Blob(['first image']));
		await a.set(k.page, { revision: 'a', image: { kind: 'uploadImage', url } });
		URL.revokeObjectURL(url);
		await b.get(k.page); // flush reads the latest revision, not the one B opened
		await b.set(k.page, { revision: 'b' });
		await b.delete(k.page);
		await b.set(k.index, []);
		const fresh = idbDrafts();
		const index = await fresh.get(k.index);
		const saved = (await fresh.get(k.page)) as { revision: string; image: { url: string } };
		const bytes = await (await fetch(saved.image.url)).text();
		return { index, conflicts, revision: saved.revision, bytes };
	}, keys);
	expect(result).toEqual({ index: [keys.page], conflicts: 1, revision: 'a', bytes: 'first image' });
});

test('signed site drafts restore all local pictures outside the Kit record', async ({ page }) => {
	const result = await page.evaluate(async (k) => {
		const { idbDrafts }: StorageModule = await import(k.module);
		const bytes = [1, 2, 3].map((n) => new Uint8Array([n]).buffer);
		const restored: number[] = [];
		const tab = () =>
			idbDrafts({
				bytes: () => bytes,
				restore: (buffers = []) => {
					for (const buffer of buffers) restored.push(new Uint8Array(buffer)[0]);
				}
			});
		const editor = tab();
		await editor.get(k.index);
		await editor.set(k.site, { collection: 'page.atmo.site', revision: 'v1', value: {} });
		const reopened = tab();
		await reopened.get(k.index);
		const draft = await reopened.get(k.site);
		return { draft, restored };
	}, keys);
	expect(result).toEqual({
		draft: { collection: 'page.atmo.site', revision: 'v1', value: {} },
		restored: [1, 2, 3]
	});
});

test('concurrent first edits have one winner and independent drafts stay indexed', async ({
	page
}) => {
	const result = await page.evaluate(async (k) => {
		const { idbDrafts }: StorageModule = await import(k.module);
		let conflicts = 0;
		const tab = () => idbDrafts(undefined, () => conflicts++);
		const a = tab(),
			b = tab();
		await Promise.all([a.get(k.index), b.get(k.index)]);
		await Promise.all([
			a.set(k.page, { revision: 'a' }),
			b.set(k.page, { revision: 'b' }),
			b.set(k.site, { revision: 'site' })
		]);
		await Promise.all([a.set(k.index, [k.page]), b.set(k.index, [k.site])]);
		const fresh = tab();
		const index = (await fresh.get(k.index)) as string[];
		return { index: index.sort(), conflicts, draft: await fresh.get(k.page) };
	}, keys);
	expect(result.index).toEqual([keys.page, keys.site]);
	expect(result.conflicts).toBe(1);
	expect(result.draft).toEqual({ revision: expect.stringMatching(/^[ab]$/) });
});

test('two blank tabs with different home IDs cannot create an ambiguous first draft', async ({
	page
}) => {
	const result = await page.evaluate(async (k) => {
		const { idbDrafts }: StorageModule = await import(k.module);
		let conflicts = 0;
		const tab = () => idbDrafts(undefined, () => conflicts++, true);
		const a = tab(),
			b = tab();
		await Promise.all([a.get(k.index), b.get(k.index)]);
		const other = `${k.page}2`;
		await Promise.all([a.set(k.page, { revision: 'a' }), b.set(other, { revision: 'b' })]);
		const fresh = tab();
		const index = (await fresh.get(k.index)) as string[];
		const home = index[0];
		const saved = await fresh.get(home);
		await fresh.set(k.site, { revision: 'site' });
		return { index, saved, conflicts, next: await fresh.get(k.index) };
	}, keys);
	expect(result.index).toHaveLength(1);
	expect(result.saved).toEqual({ revision: result.index[0] === keys.page ? 'a' : 'b' });
	expect(result.conflicts).toBe(1);
	expect(result.next).toEqual([...result.index, keys.site]);
});

test('restored revisions advance on own commits only, including deletes', async ({ page }) => {
	const result = await page.evaluate(async (k) => {
		const { idbDrafts }: StorageModule = await import(k.module);
		let conflicts = 0;
		const tab = () => idbDrafts(undefined, () => conflicts++);
		const seed = tab();
		await seed.get(k.index);
		await seed.set(k.page, { at: 'legacy' });
		const open = async () => {
			const store = tab();
			await store.get(k.index);
			await store.get(k.page);
			return store;
		};
		const a = await open(),
			b = await open(),
			c = await open(),
			d = await open();
		await a.set(k.page, { revision: 'a1' });
		await a.set(k.page, { revision: 'a2' });
		await b.delete(k.page);
		await b.set(k.index, []);
		await d.get(k.index);
		await d.get(k.page);
		await d.set(k.page, { revision: 'stale' });
		const before = await a.get(k.page);
		await a.delete(k.page);
		await c.set(k.page, { revision: 'resurrected' });
		return { before, after: await a.get(k.index), conflicts };
	}, keys);
	expect(result).toEqual({ before: { revision: 'a2' }, after: [], conflicts: 3 });
});
