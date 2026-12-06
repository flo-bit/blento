import { describe, expect, it } from 'vitest';
import { GET } from './+server';

function get(actor: string | undefined, rest: string) {
	return GET({ params: { actor, rest } } as unknown as Parameters<typeof GET>[0]) as Response;
}

describe('old subpage URLs', () => {
	it.each([
		['alice.test', 'about', '/alice.test'],
		['alice.test', 'about/edit', '/alice.test'],
		['alice.test', 'about/copy', '/alice.test'],
		['did:plc:example', 'npmx.dev', '/did:plc:example'],
		['alice.test', '', '/alice.test'],
		// Custom domains have no actor segment.
		[undefined, 'about', '/']
	])('redirects /%s/p/%s to %s', (actor, rest, location) => {
		const res = get(actor, rest);
		expect(res.status).toBe(301);
		expect(res.headers.get('Location')).toBe(location);
	});
});
