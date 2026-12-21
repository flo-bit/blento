/**
 * The plyr.fm card's server output: no gate to click, no frame, no autoplay and no request while
 * the page renders. The browser reads the track after hydration (e2e/plyr.spec.ts).
 */
import { describe, expect, it } from 'vitest';
import { render } from 'svelte/server';
import { withoutGlobalFetch } from '@atmo-dev/kit/page-sources';
import { PlyrPlayer } from '@atmo-dev/kit/plyr';
import Album from './Album.svelte';
import { demos } from './starter.ts';
import { PAGE_HOST, type PageViewHost } from '../../context.ts';
import { VIEWS } from '../views.ts';

const host: PageViewHost = { did: 'did:plc:aaaaaaaaaaaaaaaaaaaaaaaa', blobUrl: () => undefined };

async function draw(
	cardType: string,
	href: unknown,
	editing = false,
	look?: string,
	title?: string
) {
	const { result, attempts } = await withoutGlobalFetch(() =>
		render(VIEWS[cardType], {
			props: {
				node: { id: 'n', kind: 'leaf' },
				data: { settings: { href, look }, media: { title } },
				live: undefined,
				editing
			},
			context: new Map([[PAGE_HOST, host]])
		})
	);
	expect(attempts).toEqual([]);
	return result.body;
}

describe('plyr.fm card', () => {
	for (const [cardType, href] of [
		['plyr-fm', 'https://plyr.fm/embed/track/trk_aaaaaaaaaaaaaaaaaaaaaaaa.3kabc'],
		['plyr-fm-collection', 'https://plyr.fm/embed/playlist/pls_aaaaaaaaaaaaaaaaaaaaaaaa.3kabc']
	] as const) {
		it(`${cardType}: loads without a gate or an autoplaying frame`, async () => {
			const html = await draw(cardType, href);
			expect(html).toContain('data-plyr="loading"');
			expect(html).not.toMatch(/Load plyr|Load player|Use plyr\.fm/);
			expect(html).not.toContain('<iframe');
			expect(html).not.toContain('autoplay');
			expect(html).not.toContain('<button');
		});
	}

	it('shows the credited starter sleeve only for the exact release and Album look', async () => {
		const album = (href: string, title?: string) =>
			draw('plyr-fm-collection', href, false, 'album', title);
		const html = await album(demos.href);
		expect(html).toContain('demos');
		expect(html).toContain('David Hawk');
		expect(html).toContain('3 tracks · 12:39');
		expect(html).not.toMatch(/<img|<button|<iframe|<audio|<input/);
		expect(await draw('plyr-fm-collection', demos.href, false, 'auto')).not.toContain('David Hawk');
		const other = `${demos.href}x`;
		expect(await album(other)).not.toContain('David Hawk');
		expect(await album(other, 'Night music')).toContain('Night music');
		expect(await album(other, 'https://example.org')).not.toContain('example.org');
	});

	it('omits missing artists and incomplete totals without losing track controls or known durations', () => {
		const { body } = render(Album, {
			props: {
				item: {
					kind: 'playlist',
					title: '',
					href: 'javascript:alert(1)',
					tracks: [
						{ title: 'Untimed', artist: '', artwork: 'javascript:alert(2)' },
						{ title: 'Second', artist: 'The Corners', duration: 123 }
					]
				},
				player: new PlyrPlayer({ publicPlayback: true }),
				loadFrame: () => {}
			}
		});
		expect(body).toContain('Playlist');
		expect(body).toContain('aria-label="Play Untimed"');
		expect(body).toContain('aria-label="Play Second by The Corners"');
		expect(body.match(/2:03/g)).toHaveLength(1);
		expect(body).not.toMatch(/<img|javascript:|<audio|<iframe|undefined/);
	});

	it('is inert while editing', async () => {
		const html = await draw('plyr-fm', 'https://plyr.fm/embed/track/873', true);
		expect(html).toMatch(/<div[^>]*class="plyr-card[^"]*"[^>]*inert/);
	});

	it('draws nothing from a link outside plyr.fm embeds', async () => {
		for (const href of [
			'https://evil.example/embed/track/1',
			'https://plyr.fm/track/1',
			'javascript:alert(1)',
			undefined
		]) {
			const html = await draw('plyr-fm', href);
			expect(html).toContain('Invalid plyr.fm link');
			expect(html).not.toContain('evil.example');
			expect(html).not.toContain('<iframe');
		}
	});
});
