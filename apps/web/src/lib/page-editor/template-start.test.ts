import { afterEach, expect, it, vi } from 'vitest';
import { blankDocument } from '@atmo-dev/kit/page-editor/core';

const initial = blankDocument('did:plc:aaaaaaaaaaaaaaaaaaaaaaaa', '3lcqwrgw7yy22');
afterEach(() => {
	vi.unstubAllGlobals();
	vi.resetModules();
});

it.each([
	undefined,
	{
		open() {
			throw Error('Storage disabled');
		}
	}
])('keeps new templates available in memory when the browser denies storage', async (storage) => {
	vi.stubGlobal('indexedDB', storage);
	const { templateStartAllowed, startingPoint, idbDrafts } = await import('./drafts.ts');
	expect(await templateStartAllowed(initial, false)).toBe(true);
	expect(await templateStartAllowed(initial, true)).toBe(false);
	await expect(startingPoint(initial.did)).rejects.toThrow('Local drafts unavailable');
	const open = vi.fn();
	vi.stubGlobal('indexedDB', { open });
	await idbDrafts().get('key');
	expect(open).not.toHaveBeenCalled();
});

it('never treats existing drafts, invalid indexes or read failures as an unavailable store', async () => {
	let entries: unknown = [];
	let fail = false;
	const database = {
		transaction() {
			if (fail) throw Error('Failed read');
			const request = { result: entries, onsuccess: () => {} };
			const tx = {
				oncomplete: () => {},
				onabort: () => {},
				abort() {
					this.onabort();
				},
				objectStore() {
					return {
						get: (key: string) => (key.endsWith(':index') ? request : { result: undefined })
					};
				}
			};
			queueMicrotask(() => {
				request.onsuccess();
				tx.oncomplete();
			});
			return tx;
		}
	};
	vi.stubGlobal('indexedDB', {
		open() {
			const req = { result: database, onsuccess: () => {} };
			queueMicrotask(() => req.onsuccess());
			return req;
		}
	});
	const { templateStartAllowed } = await import('./drafts.ts');
	expect(await templateStartAllowed(initial, false)).toBe(true);
	entries = [`page.atmo.draft:${initial.did}:page`];
	expect(await templateStartAllowed(initial, false)).toBe(false);
	entries = 'broken';
	await expect(templateStartAllowed(initial, false)).rejects.toBeUndefined();
	fail = true;
	await expect(templateStartAllowed(initial, false)).rejects.toThrow('Failed read');
});
