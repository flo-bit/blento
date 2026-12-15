import type { Component } from 'svelte';
import { describe, expect, it } from 'vitest';
import { render } from 'svelte/server';
import { withoutGlobalFetch } from '@atmo-dev/kit/page-sources';
import { PAGE_HOST, type PageViewHost } from '../../context.ts';
import GuestbookView from './GuestbookView.svelte';

const DID = 'did:plc:aaaaaaaaaaaaaaaaaaaaaaaa';
const host: PageViewHost = { did: DID, blobUrl: () => undefined };
const href = 'https://bsky.app/profile/owner.example/post/3kpost';

function reply(index: number, extra: Record<string, unknown> = {}) {
	return {
		$type: 'app.bsky.feed.defs#threadViewPost',
		post: {
			uri: `at://did:plc:guest${index}/app.bsky.feed.post/3k${index}`,
			cid: `bafy${index}`,
			author: {
				did: `did:plc:guest${index}`,
				handle: `guest${index}.example`,
				displayName: `Guest ${index}`
			},
			record: {
				text: `Reply number ${index}`,
				createdAt: `2026-12-${String(20 - index).padStart(2, '0')}T10:00:00Z`
			},
			...extra
		}
	};
}

async function draw(loaded: unknown, settings: Record<string, unknown> = { href }, kind = 'grid') {
	const { result, attempts } = await withoutGlobalFetch(() =>
		render(GuestbookView as unknown as Component<Record<string, unknown>>, {
			props: {
				node: { id: 'n', kind: 'leaf' },
				section: { kind },
				data: { settings, loaded },
				live: undefined,
				editing: false
			},
			context: new Map([[PAGE_HOST, host]])
		})
	);
	expect(attempts).toEqual([]);
	return result.body;
}

describe('guestbook', () => {
	it('serves every reply in the order it was loaded, with the labeled reply link', async () => {
		const html = await draw([1, 2, 3, 4, 5, 6, 7].map((index) => reply(index)));
		const names = [...html.matchAll(/class="name[^"]*">([^<]+)</g)].map((match) => match[1]);
		expect(names).toEqual([1, 2, 3, 4, 5, 6, 7].map((index) => `Guest ${index}`));
		expect(html).toContain('7 replies');
		expect(html).toContain(`href="${href}"`);
		expect(html).toContain('Reply on Bluesky');
		expect(html.match(/aria-haspopup="dialog"/g)).toHaveLength(7);
		// Pages sideways: nothing in the card scrolls down.
		expect(html).not.toMatch(/overflow-y-auto/);
	});

	it('keeps a duplicate out and labeled media on Bluesky', async () => {
		const image = {
			$type: 'app.bsky.embed.images#view',
			images: [
				{ thumb: 'https://cdn.bsky.app/t', fullsize: 'https://cdn.bsky.app/f', alt: 'Hidden' }
			]
		};
		const html = await draw([
			reply(1, { embed: image, labels: [{ val: 'graphic-media' }] }),
			reply(1),
			reply(2, { embed: image })
		]);
		expect(html).toContain('2 replies');
		expect(html).toContain('Media is on Bluesky');
		expect(html.match(/https:\/\/cdn\.bsky\.app\/t/g)).toHaveLength(1);
	});

	it('drops an unsafe post link and says when there is nothing yet', async () => {
		const html = await draw([], { href: 'javascript:alert(1)' });
		expect(html).toContain('No replies yet');
		expect(html).not.toMatch(/javascript:|Reply on Bluesky/);
		expect(await draw([])).toContain('Reply on Bluesky');
	});

	it('waits for the browser when the page loaded nothing', async () => {
		const html = await draw(undefined);
		expect(html).toContain('role="status"');
		expect(html).not.toContain('No replies yet');
	});

	it('sizes a section by its replies: up to four rows of one, two or three columns', async () => {
		const html = await draw(
			[1, 2, 3, 4, 5].map((index) => reply(index)),
			{ href },
			'guestbook'
		);
		expect(html).toMatch(/--r1: 4; --r2: 3; --r3: 2/);
		// Where a page starts at two columns (every sixth) and at three (every sixth too).
		expect(html.match(/reply p2 p3/g)).toHaveLength(1);
	});
});
