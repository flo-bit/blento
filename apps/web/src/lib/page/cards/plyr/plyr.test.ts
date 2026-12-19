/**
 * The plyr.fm card's server output: no gate to click, no frame, no autoplay and no request while
 * the page renders. The browser reads the track after hydration (e2e/plyr.spec.ts).
 */
import { describe, expect, it } from 'vitest';
import { render } from 'svelte/server';
import { withoutGlobalFetch } from '@atmo-dev/kit/page-sources';
import { PAGE_HOST, type PageViewHost } from '../../context.ts';
import { VIEWS } from '../views.ts';

const host: PageViewHost = { did: 'did:plc:aaaaaaaaaaaaaaaaaaaaaaaa', blobUrl: () => undefined };

async function draw(cardType: string, href: unknown, editing = false) {
	const { result, attempts } = await withoutGlobalFetch(() =>
		render(VIEWS[cardType], {
			props: {
				node: { id: 'n', kind: 'leaf' },
				data: { settings: { href } },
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
