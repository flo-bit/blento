import { describe, expect, it } from 'vitest';
import { entryOf } from '#lib/gallery/catalog.ts';
import { readPasted } from './input.ts';

const of = (id: string, input: string) => readPasted(entryOf(id)!, input);

describe('pasted input', () => {
	it('points a post card at the pasted post, from a link or an AT URI', () => {
		const uri = 'at://did:plc:z72i7hdynmk6r22z27h6tvur/app.bsky.feed.post/3abc';
		for (const input of [
			uri,
			'https://bsky.app/profile/did:plc:z72i7hdynmk6r22z27h6tvur/post/3abc'
		]) {
			const pasted = of('blueskyPost', input);
			expect(pasted.kind).toBe('example');
			if (pasted.kind === 'example') {
				expect(pasted.example.settings.uri).toBe(uri);
				expect(pasted.example.live).toBe(true);
				expect(pasted.example.saved).toBeUndefined();
			}
		}
	});

	it('points a GitHub card at the pasted account, not the example', () => {
		const pasted = of('githubProfile', 'https://github.com/octocat');
		expect(pasted.kind === 'example' && pasted.example.settings.user).toBe('octocat');
	});

	it('takes a handle as the owner only for cards that read the owner', () => {
		expect(of('latestPost', '@Bsky.App')).toMatchObject({ kind: 'handle', handle: 'bsky.app' });
		expect(of('blueskyPost', 'bsky.app')).toMatchObject({ kind: 'error' });
	});

	it('says why an address does not fit', () => {
		expect(of('clock', 'https://github.com/octocat')).toMatchObject({ kind: 'error' });
		expect(of('link', 'not a link')).toMatchObject({ kind: 'error' });
	});
});
