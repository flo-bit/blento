import { describe, expect, it } from 'vitest';
import { deleteSiteData } from './deleteSite.ts';

const did = 'did:plc:alice';
const site = `at://${did}/page.atmo.site/self`;

function repo(fail: (key: string) => boolean = () => false) {
	const records = new Map<string, Record<string, unknown>>([
		['app.blento.card/3a', {}],
		['app.blento.card/3b', {}],
		['app.blento.page/blento.self', {}],
		['app.blento.section/3s', {}],
		['app.blento.settings/self', {}],
		['site.standard.publication/blento.self', {}],
		['site.standard.publication/3other', {}],
		['page.atmo.page/3home', { site }],
		['page.atmo.page/3more', { site }],
		['page.atmo.page/3theirs', { site: `at://${did}/page.atmo.site/other` }],
		['page.atmo.site/self', { home: `at://${did}/page.atmo.page/3home` }],
		['page.atmo.site/other', {}],
		['app.bsky.feed.post/3p', {}]
	]);
	const removed: string[] = [];
	const run = (atmo: boolean) =>
		deleteSiteData({
			did,
			atmo,
			list: async (collection) =>
				[...records]
					.filter(([key]) => key.startsWith(`${collection}/`))
					.map(([key, value]) => ({ uri: `at://${did}/${key}`, value })),
			remove: async (collection, rkey) => {
				const key = `${collection}/${rkey}`;
				if (fail(key)) return false;
				removed.push(key);
				records.delete(key);
				return true;
			}
		});
	return { records, removed, run };
}

describe('delete all my data', () => {
	it('with the write path on, also deletes the page.atmo site: its pages, then site/self last', async () => {
		const { records, removed, run } = repo();
		await run(true);
		expect(removed.slice(-3)).toEqual([
			'page.atmo.page/3home',
			'page.atmo.page/3more',
			'page.atmo.site/self'
		]);
		// What is left is not this app's: another publication, another page.atmo site, a post.
		expect([...records.keys()]).toEqual([
			'site.standard.publication/3other',
			'page.atmo.page/3theirs',
			'page.atmo.site/other',
			'app.bsky.feed.post/3p'
		]);
	});

	it('with the write path off, leaves page.atmo records alone', async () => {
		const { records, removed, run } = repo();
		await run(false);
		expect(removed.filter((key) => key.startsWith('page.atmo'))).toEqual([]);
		expect(records.has('page.atmo.site/self')).toBe(true);
		expect(records.has('app.blento.card/3a')).toBe(false);
	});

	it('a page that cannot be deleted stops it before the site record, with an error', async () => {
		const { records, run } = repo((key) => key === 'page.atmo.page/3more');
		await expect(run(true)).rejects.toThrow('could not be deleted');
		expect(records.has('page.atmo.site/self')).toBe(true);
		const site = repo((key) => key === 'page.atmo.site/self');
		await expect(site.run(true)).rejects.toThrow('could not be deleted');
	});

	it('deletes the site record of a site without pages or legacy records', async () => {
		const { records, removed, run } = repo();
		for (const key of [...records.keys()]) if (key !== 'page.atmo.site/self') records.delete(key);
		await run(true);
		expect(removed).toEqual(['page.atmo.site/self']);
	});
});
