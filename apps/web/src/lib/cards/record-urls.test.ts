import { describe, expect, it, vi } from 'vitest';
import { render } from 'svelte/server';
import type { Component } from 'svelte';
import type { Item } from '#lib/types.ts';

const { additional } = vi.hoisted(() => ({ additional: {} as Record<string, unknown> }));
vi.mock('#lib/website/data/context.ts', () => ({
	getCanEdit: () => () => false,
	getAdditionalUserData: () => additional,
	getDidContext: () => 'did:plc:owner',
	getHandleContext: () => 'owner.test'
}));
vi.mock('$app/state', () => ({
	page: { data: {}, url: new URL('https://blento.app/owner.test/blog'), params: {} }
}));
vi.mock('#lib/cards/index.ts', () => ({ CardDefinitionsByType: {} }));
vi.mock('./social/SkyboardCard/api.remote', () => ({ fetchSkyboardBoard: vi.fn() }));
vi.mock('./social/RoomyChatCard/api.remote', () => ({ fetchRoomyRoom: vi.fn() }));

import PlyrFMCard from '#lib/page/cards/plyr/PlyrView.svelte';
import { PAGE_HOST } from '#lib/page/context.ts';
import KickstarterCard from './social/KickstarterCard/KickstarterCard.svelte';
import BaserowFormCard from './social/BaserowFormCard/BaserowFormCard.svelte';
import LivestreamEmbedCard from '#lib/page/cards/livestream/LivestreamView.svelte';
import EmbedCard from './media/EmbedCard/EmbedCard.svelte';
import SkyboardCard from './social/SkyboardCard/SkyboardCard.svelte';
import RoomyChatCard from './social/RoomyChatCard/RoomyChatCard.svelte';
import KichRecipeCard from './social/KichRecipeCard/KichRecipeCard.svelte';
import KichRecipeCollectionCard from './social/KichRecipeCollectionCard/KichRecipeCollectionCard.svelte';
import KichCookingLogCard from './social/KichCookingLogCard/KichCookingLogCard.svelte';
import GermDMCard from './social/GermDMCard/GermDMCard.svelte';
import Articles from '#lib/page/cards/articles/Articles.svelte';
import External from '#lib/components/post/embeds/External.svelte';
import BlogListPage from '../../routes/[[actor=actor]]/blog/+page.svelte';
import BlogPostPage from '../../routes/[[actor=actor]]/blog/[rkey]/+page.svelte';

const UNSAFE = [
	'javascript:alert(1)',
	'JavaScript:alert(1)',
	'java\nscript:alert(1)',
	' javascript:alert(1)',
	'javascript://stream.place/%0aalert(1)',
	'javascript://plyr.fm/embed/%0aalert(1)',
	'data:text/html,<script>alert(1)</script>',
	'vbscript:msgbox(1)'
];

/** No URL attribute in the SSR output may carry an executable scheme. */
function expectNoExecutableUrl(body: string) {
	expect(body).not.toMatch(/\b(?:src|href|action|formaction)\s*=\s*"\s*(?:java|vb)script:/i);
	expect(body).not.toMatch(/\b(?:src|href|action|formaction)\s*=\s*"\s*data:/i);
	expect(body).not.toMatch(/\b(?:src|href|action|formaction)\s*=\s*"[^"]*\s(?:java|vb)script:/i);
}

function card(cardType: string, cardData: Record<string, unknown>) {
	return { id: 'card1', cardType, cardData } as unknown as Item;
}

function renderCard(component: unknown, item: Item) {
	if (component === PlyrFMCard || component === LivestreamEmbedCard) {
		return render(component as typeof PlyrFMCard, {
			props: {
				node: { id: item.id, kind: 'leaf' },
				data: { settings: item.cardData },
				live: undefined,
				editing: false
			},
			context: new Map([[PAGE_HOST, { did: 'did:plc:owner', blobUrl: () => undefined }]])
		}).body;
	}
	return render(component as Component<{ item: Item; isEditing?: boolean }>, {
		props: { item, isEditing: false }
	}).body;
}

describe('record URLs rendered by cards and pages', () => {
	describe.each(UNSAFE)('%j', (url) => {
		it('iframe cards render no frame', () => {
			const iframes = [
				renderCard(PlyrFMCard, card('plyr-fm', { href: url })),
				renderCard(KickstarterCard, card('kickstarter', { src: url, widgetType: 'card' })),
				renderCard(BaserowFormCard, card('baserow-form', { href: url })),
				renderCard(LivestreamEmbedCard, card('livestreamEmbed', { href: url, embed: url })),
				renderCard(EmbedCard, card('embed', { href: url }))
			];
			for (const body of iframes) {
				expect(body).not.toContain('<iframe');
				expectNoExecutableUrl(body);
			}
		});

		it('link cards drop the destination', () => {
			additional['kich-recipe'] = { card1: { name: 'Recipe' } };
			additional['kich-recipe-collection'] = {
				card1: { collection: { name: 'Collection' }, recipes: [] }
			};
			additional['kich-cooking-log'] = [
				{ uri: 'at://did:plc:owner/x/1', recipeUri: url, recipeRkey: undefined, createdAt: '' }
			];
			additional['germ'] = { messageMeUrl: url, showButtonTo: 'everyone' };
			const bodies = [
				renderCard(SkyboardCard, card('skyboard', { href: url })),
				renderCard(RoomyChatCard, card('roomyChat', { href: url })),
				renderCard(KichRecipeCard, card('kich-recipe', { href: url })),
				renderCard(KichRecipeCollectionCard, card('kich-recipe-collection', { href: url })),
				renderCard(KichCookingLogCard, card('kich-cooking-log', {})),
				renderCard(GermDMCard, card('germ', {})),
				render(Articles, { props: { entries: [{ title: 't', date: '2026-01-01', href: url }] } })
					.body,
				render(External, {
					props: {
						data: {
							type: 'external',
							external: { href: url, thumb: '', title: 't', description: 'd' }
						}
					}
				}).body
			];
			for (const body of bodies) expectNoExecutableUrl(body);
		});

		it('blog pages fall back to the Bluesky profile', () => {
			const hostProfile = { handle: 'owner.test', url, hasBlento: true };
			const list = render(BlogListPage as unknown as Component<{ data: unknown }>, {
				props: {
					data: {
						did: 'did:plc:owner',
						hostProfile,
						posts: [{ title: 'Post', href: url, rkey: 'a' }]
					}
				}
			}).body;
			const post = render(BlogPostPage as unknown as Component<{ data: unknown }>, {
				props: {
					data: {
						did: 'did:plc:owner',
						hostProfile,
						post: { title: 'Post' },
						externalUrl: url,
						rkey: 'a'
					}
				}
			}).body;
			for (const body of [list, post]) {
				expect(body).toContain('href="https://bsky.app/profile/owner.test"');
				expectNoExecutableUrl(body);
			}
		});
	});

	it('keeps valid embeds', () => {
		expect(
			renderCard(PlyrFMCard, card('plyr-fm', { href: 'https://plyr.fm/embed/track/1' }))
		).toContain('data-plyr="loading"');
		expect(
			renderCard(
				KickstarterCard,
				card('kickstarter', {
					src: 'https://www.kickstarter.com/projects/a/b/widget/card.html?v=2',
					widgetType: 'card'
				})
			)
		).toContain('src="https://www.kickstarter.com/projects/a/b/widget/card.html?v=2"');
		expect(
			renderCard(BaserowFormCard, card('baserow-form', { href: 'https://baserow.io/form/abc' }))
		).toContain('src="https://baserow.io/form/abc"');
		const stream = renderCard(
			LivestreamEmbedCard,
			card('livestreamEmbed', { embed: 'https://stream.place/embed/owner.test' })
		);
		expect(stream).toContain('Load stream.place player');
		expect(stream).not.toContain('<iframe');
		expect(renderCard(EmbedCard, card('embed', { href: 'https://example.com/' }))).toContain(
			'src="https://example.com/"'
		);
	});

	it('rejects lookalike embed hosts and paths', () => {
		for (const href of [
			'https://plyr.fm.evil.example/embed/track/1',
			'https://plyr.fm/track/1',
			'http://plyr.fm/embed/track/1'
		]) {
			expect(renderCard(PlyrFMCard, card('plyr-fm', { href }))).not.toContain('<iframe');
		}
		expect(
			renderCard(
				LivestreamEmbedCard,
				card('livestreamEmbed', { embed: 'https://stream.place.evil.example/x' })
			)
		).not.toContain('<iframe');
		expect(
			renderCard(
				KickstarterCard,
				card('kickstarter', { src: 'https://www.kickstarter.com/anything', widgetType: 'card' })
			)
		).not.toContain('<iframe');
	});
});
