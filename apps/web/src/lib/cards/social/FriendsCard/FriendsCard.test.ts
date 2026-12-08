import { describe, expect, it, vi } from 'vitest';
import { render } from 'svelte/server';
import type { Item } from '#lib/types.ts';
import FriendsCard from './FriendsCard.svelte';
import UpdatedBlentosCard from '../../special/UpdatedBlentos/UpdatedBlentosCard.svelte';

const { profiles } = vi.hoisted(() => ({
	profiles: [
		{
			did: 'did:plc:friend',
			handle: 'friend.test',
			displayName: 'Friend',
			hasBlento: true,
			url: ''
		}
	]
}));
vi.mock('#lib/website/data/context.ts', () => ({
	getCanEdit: () => () => false,
	getAdditionalUserData: () => ({ profiles })
}));
vi.mock('#lib/atproto/methods.ts', () => ({ getBlentoOrBskyProfile: vi.fn() }));
const item = { cardType: 'profiles', cardData: { friends: ['did:plc:friend'] } } as Item;

describe('third-party profile navigation', () => {
	it.each([
		'javascript:alert(1)',
		'java\nscript:alert(1)',
		'data:text/html,<script>alert(1)</script>',
		'https://user:pass@example.com'
	])('falls back instead of rendering unsafe profile URL: %s', (url) => {
		profiles[0].url = url;
		const friend = render(FriendsCard, { props: { item } }).body;
		expect(friend).toContain('href="https://bsky.app/profile/friend.test"');
		const updated = render(UpdatedBlentosCard, { props: { item } }).body;
		expect(updated).toContain('href="/p/friend.test"');
		for (const body of [friend, updated]) {
			expect(body).not.toMatch(/href="(?:javascript|data|vbscript):/i);
			expect(body).not.toContain('user:pass@');
		}
	});
	it('preserves a valid external site in both cards', () => {
		profiles[0].url = 'https://friend.example';
		for (const component of [FriendsCard, UpdatedBlentosCard]) {
			expect(render(component, { props: { item } }).body).toContain(
				'href="https://friend.example/"'
			);
		}
	});
});
