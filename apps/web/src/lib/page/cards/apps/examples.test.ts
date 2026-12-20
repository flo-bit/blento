import { describe, expect, it } from 'vitest';
import { render } from 'svelte/server';
import { PAGE_HOST, type PageViewHost } from '../../context.ts';
import { VIEWS } from '../views.ts';
import { rpgActor, atmochiPet } from '../loads.ts';
import { nodeFor } from '../live.svelte.ts';
import type { SourceReader } from '@atmo-dev/kit/page';

const owner = 'did:plc:abcdefghijklmnopqrstuvwx';
const guest = 'did:example:atmo-guest';
function draw(type: string, editing: boolean, did = guest, loaded?: unknown, settings = {}) {
	const host: PageViewHost = {
		did,
		handle: 'guest.invalid',
		blobUrl: () => undefined,
		canEdit: () => true
	};
	return render(VIEWS[type], {
		props: {
			node: { id: 'n', kind: 'leaf' },
			data: { settings, loaded },
			live: undefined,
			editing
		},
		context: new Map([[PAGE_HOST, host]])
	}).body;
}

describe('app card examples', () => {
	it.each([
		['atmochiPet', 'Hatch a pet on Atmochi'],
		['rpgActor', 'Create a character on rpg.actor'],
		['bufoStatus', 'Set a Bufo status'],
		['npmxLikes', 'Like packages on npmx'],
		['recentPopfeedReviews', 'Review on Popfeed'],
		['atprotocollections', 'Sign in to show your apps'],
		['githubProfile', 'Enter a GitHub username'],
		['githubContributors', 'Enter a GitHub repository'],
		['guestbook', 'Choose a Bluesky post']
	])('keeps %s artwork in the editor, even for an owner preview', (type, hint) => {
		const settings = {};
		const example = draw(type, true, guest, undefined, settings);
		expect(example).toContain(hint);
		expect(example).toContain('inert');
		expect(example).not.toMatch(/<button|flo-bit|at:\/\/|did:plc:/);
		expect(settings).toEqual({});
		const page = draw(type, false);
		expect(page).not.toMatch(/<img|sveltejs\/svelte|Love your page|typescript|324 contributions/);
	});

	it.each(['rpgActor', 'atmochiPet'])('does not replace a pending %s with artwork', (type) => {
		expect(draw(type, true, owner)).not.toMatch(/<img|data-owner-setup/);
		expect(draw(type, true, guest, {})).not.toMatch(/<img|data-owner-setup/);
		for (const example of [draw(type, true), draw(type, true, owner, null)]) {
			expect(example).toContain(`data-owner-setup="${type}"`);
			expect(example).not.toContain('<a ');
		}
		expect(draw(type, true, owner, null)).toMatch(/<img[^>]+src="data:image\/png;base64,/);
		expect(draw(type, false, owner, null)).not.toMatch(/<img|data-owner-setup/);
		expect(draw(type, false)).not.toContain('data-owner-setup');
	});

	it('preserves actual records, including a pet without a shared sprite', () => {
		const pet = draw('atmochiPet', true, owner, { name: 'Pebble' });
		expect(pet).toContain('Pebble');
		expect(pet).not.toContain('<img');
		expect(draw('githubProfile', true, owner, undefined, { user: 'ada' })).not.toContain(
			'Enter a GitHub'
		);
		expect(draw('guestbook', true, owner, undefined, { uri: 'at://example' })).not.toContain(
			'Love your page'
		);
	});

	it.each([
		['rpgActor', rpgActor],
		['atmochiPet', atmochiPet]
	] as const)('distinguishes an unavailable %s from a missing record', async (kind, load) => {
		const node = nodeFor(kind, {}, owner);
		const sources = (code: string) =>
			({
				context: { ownerDid: owner },
				resolveNode: async () => ({ record: { status: 'unavailable', diagnostics: [{ code }] } })
			}) as unknown as SourceReader;
		expect(await load(node, sources('timeout'))).toBeUndefined();
		expect(await load(node, sources('notFound'))).toBeNull();
	});
});
