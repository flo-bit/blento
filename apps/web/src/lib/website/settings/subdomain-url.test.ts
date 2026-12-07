import { describe, expect, it } from 'vitest';
import { nextSiteUrl } from './subdomain-url';

const ownHosts = ['atmo.page', 'blento.app'];
const root = 'atmo.page';
const legacy = { ownHosts, root, fallback: 'https://atmo.page/alice.test' };
const atmo = { ownHosts, root, fallback: undefined };

describe('nextSiteUrl', () => {
	it('legacy record: a claim writes the subdomain, a release the canonical address', () => {
		expect(nextSiteUrl({ ...legacy, current: undefined, claimed: 'https://al.atmo.page' })).toBe(
			'https://al.atmo.page'
		);
		expect(
			nextSiteUrl({
				...legacy,
				current: 'https://blento.app/alice',
				claimed: 'https://al.atmo.page'
			})
		).toBe('https://al.atmo.page');
		expect(nextSiteUrl({ ...legacy, current: 'https://al.atmo.page', claimed: undefined })).toBe(
			'https://atmo.page/alice.test'
		);
	});
	it('page.atmo site: a claim sets canonicalUrl, a release removes it', () => {
		expect(nextSiteUrl({ ...atmo, current: undefined, claimed: 'https://al.atmo.page' })).toBe(
			'https://al.atmo.page'
		);
		expect(
			nextSiteUrl({ ...atmo, current: 'https://old.atmo.page', claimed: 'https://al.atmo.page' })
		).toBe('https://al.atmo.page');
		expect(nextSiteUrl({ ...atmo, current: 'https://al.atmo.page', claimed: undefined })).toBe(
			null
		);
	});
	it('keeps a custom domain and leaves unchanged urls alone', () => {
		for (const options of [legacy, atmo]) {
			expect(
				nextSiteUrl({
					...options,
					current: 'https://alice.example',
					claimed: 'https://al.atmo.page'
				})
			).toBeUndefined();
			expect(
				nextSiteUrl({
					...options,
					current: 'https://al.atmo.page',
					claimed: 'https://al.atmo.page'
				})
			).toBeUndefined();
		}
		expect(nextSiteUrl({ ...atmo, current: undefined, claimed: undefined })).toBeUndefined();
	});
	it('does not take a look-alike host for its own', () => {
		expect(
			nextSiteUrl({ ...atmo, current: 'https://evilatmo.page', claimed: 'https://al.atmo.page' })
		).toBeUndefined();
	});
});
