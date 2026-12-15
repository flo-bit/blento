import { expect, it } from 'vitest';
import { atmosphere } from './atmosphere.ts';

const did = 'did:plc:leoreviewfixtureaaaaaaaa';

it('only offers known public profiles, not inferred clients for shared formats', () => {
	expect(atmosphere('bsky.app', did).href).toBe(`https://bsky.app/profile/${did}`);
	expect(atmosphere('grain.social', did).href).toBe(`https://grain.social/profile/${did}`);
	expect(atmosphere('standard.site', did)).toMatchObject({
		name: 'Articles',
		href: `https://pdsls.dev/at://${did}#collections:site.standard`
	});
	for (const domain of ['dasl.ing', 'atmo.page', 'atmo.tools', 'bsky.example', 'new.example']) {
		const group = atmosphere(domain, did);
		expect(group.href).toBe(group.records);
		expect(group.profile).toBe(false);
	}
	expect(atmosphere('new.example', did).name).toBe('new.example');
});
