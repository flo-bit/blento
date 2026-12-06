import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { WebsiteData } from '../types';

const { putRecord, deleteRecord } = vi.hoisted(() => ({
	putRecord: vi.fn().mockResolvedValue({}),
	deleteRecord: vi.fn().mockResolvedValue(true)
}));

vi.mock('#lib/atproto/index.ts', () => ({ putRecord, deleteRecord }));
vi.mock('../cards', () => ({ CardDefinitionsByType: {} }));
vi.mock('$app/env/public', () => ({ PUBLIC_ENABLE_NODE_MIGRATION: 'false' }));

import { savePage } from './save';

function page(): WebsiteData {
	return {
		page: 'blento.self',
		did: 'did:plc:example',
		handle: 'example.test',
		cards: [],
		sections: [],
		publication: { name: 'Example', description: 'Bio', preferences: { accentColor: 'red' } },
		profile: { did: 'did:plc:example', handle: 'example.test' } as WebsiteData['profile'],
		additionalData: {},
		updatedAt: 0
	};
}

beforeEach(() => {
	putRecord.mockClear();
	deleteRecord.mockClear();
	vi.stubGlobal('fetch', vi.fn().mockResolvedValue({}));
});

describe('savePage metadata', () => {
	it('writes the home page to app.blento.page even if metadata has not changed', async () => {
		const data = page();
		await savePage(data, [], []);

		expect(putRecord).toHaveBeenCalledWith({
			collection: 'app.blento.page',
			rkey: 'blento.self',
			record: expect.objectContaining({ name: 'Example', url: 'https://blento.app/example.test' })
		});
		expect(putRecord).not.toHaveBeenCalledWith(
			expect.objectContaining({ collection: 'site.standard.publication' })
		);
		expect(fetch).toHaveBeenCalledWith('/did:plc:example/og-new.png', { method: 'POST' });
	});

	it('deletes only the legacy blento.self publication record after writing the home page', async () => {
		const data = page();
		await savePage(data, [], []);

		expect(deleteRecord).toHaveBeenCalledTimes(1);
		expect(deleteRecord).toHaveBeenCalledWith({
			collection: 'site.standard.publication',
			rkey: 'blento.self'
		});
		expect(putRecord.mock.invocationCallOrder[0]).toBeLessThan(
			deleteRecord.mock.invocationCallOrder[0]
		);
	});

	it('keeps the legacy record if writing the home page fails', async () => {
		putRecord.mockRejectedValueOnce(new Error('PDS down'));
		const data = page();
		await expect(savePage(data, [], [])).rejects.toThrow();
		expect(deleteRecord).not.toHaveBeenCalled();
	});
});

describe('savePage sections', () => {
	it('re-writes existing sections but never deletes one', async () => {
		const data = page();
		const grid = { id: 'g1', sectionType: 'grid', page: 'blento.self', index: 0, sectionData: {} };
		const hero = { id: 'h1', sectionType: 'hero', page: 'blento.self', index: -1, sectionData: {} };
		data.sections = [grid, hero];
		await savePage(data, [], [], [grid, hero, { ...grid, id: 'gone' }]);

		const sectionPuts = putRecord.mock.calls
			.map(([arg]) => arg)
			.filter((arg) => arg.collection === 'app.blento.section')
			.map((arg) => arg.rkey);
		expect(sectionPuts.sort()).toEqual(['g1', 'h1']);
		expect(deleteRecord).not.toHaveBeenCalledWith(
			expect.objectContaining({ collection: 'app.blento.section' })
		);
	});

	it('always writes the main page record', async () => {
		const data = page();
		data.page = 'blento.about';
		await savePage(data, [], []);
		expect(putRecord).toHaveBeenCalledWith(
			expect.objectContaining({ collection: 'app.blento.page', rkey: 'blento.self' })
		);
	});
});
