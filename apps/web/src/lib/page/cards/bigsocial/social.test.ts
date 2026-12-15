import { describe, it, expect } from 'vitest';
import { render } from 'svelte/server';
import { PAGE_HOST } from '../../context.ts';
import { looksOf } from '../../look.ts';
import { detectPlatform, platformsData } from '../../platforms.ts';
import { toLeaf } from '../../bridge/item.ts';
import { SOCIAL_PRESET } from '../../social.ts';
import { foreground } from './marks.ts';
import BigSocialView from './BigSocialView.svelte';
import BigSocialRow from './BigSocialRow.svelte';
import SocialIcons from './SocialIcons.svelte';

const ctx = {
	did: 'did:example:sol',
	todo: [],
	platformHex: (key: string) => platformsData[key]?.hex,
	detectPlatform
};
const context = new Map([[PAGE_HOST, { did: ctx.did, blobUrl: () => '/demo.png' }]]);
const href = 'https://github.com/sol-example';
const tile = {
	id: 'a',
	kind: 'leaf',
	content: { $type: 'page.atmo.content#link', uri: href, title: '@sol-example' },
	presentation: { $type: 'page.atmo.presentation#icon', platform: 'github' }
};

describe('social looks', () => {
	it('resolves independent tile and group defaults for grid and list SSR, even with one link', () => {
		const site = { cardLooks: { bigsocial: 'profile', [SOCIAL_PRESET]: 'bare' } };
		const group = { id: 'group', kind: 'container', preset: SOCIAL_PRESET, children: [tile] };
		for (const [cardLooks, look, single, icons] of [
			[{}, undefined, 'profile', 'bare'],
			[{ bigsocial: 'clear' }, undefined, 'clear', 'bare'],
			[{ [SOCIAL_PRESET]: 'soft-square' }, undefined, 'profile', 'soft-square'],
			[{ bigsocial: 'auto', [SOCIAL_PRESET]: 'auto' }, undefined, 'auto', 'solid-circle'],
			[{}, 'auto', 'auto', 'solid-circle']
		] as const) {
			const contextWithThemes = { ...ctx, lookThemes: { site, page: { cardLooks } } };
			const { item } = toLeaf({ ...tile, style: { look } }, contextWithThemes)!;
			const { body } = toLeaf({ ...group, style: { look } }, contextWithThemes)!;
			if (body.kind !== 'social') throw Error('Missing social group');
			if (single === 'clear') expect(item.color).toBe('transparent');
			for (const row of [true, false]) {
				const html = row
					? render(BigSocialRow, { props: { item, section: { kind: 'links' } }, context }).body
					: render(BigSocialView, {
							props: { editing: false, data: { settings: item.cardData } },
							context
						}).body;
				expect(html).toContain(`data-social-look="${single}"`);
				expect(render(SocialIcons, { props: { group: body.group, row }, context }).body).toContain(
					icons
				);
			}
		}
	});
	it.each(looksOf('bigsocial'))(
		'draws $id on the server as one authored link in both layouts',
		({ id }) => {
			const { item } = toLeaf({ ...tile, style: { look: id } }, ctx)!;
			for (const body of [
				render(BigSocialView, {
					props: { editing: false, data: { settings: item.cardData, color: item.color } },
					context
				}).body,
				render(BigSocialRow, { props: { item, section: { kind: 'links' } }, context }).body
			]) {
				expect(body).toContain(`data-social-look="${id}"`);
				expect(body.match(/<a /g)).toHaveLength(1);
				expect(body).toContain(`href="${href}"`);
				expect(body).toContain('@sol-example');
			}
			if (id === 'clear') expect(item.color).toBe('transparent');
		}
	);
	it.each(looksOf(SOCIAL_PRESET))(
		'preserves order, unknown and duplicate destinations in grouped $id SSR',
		({ id }) => {
			const unknown = {
				...tile,
				id: 'other',
				content: { ...tile.content, uri: 'https://example.org/other', title: 'Other' },
				presentation: { ...tile.presentation, platform: 'unlisted' }
			};
			const { body } = toLeaf(
				{
					id: 'group',
					kind: 'container',
					preset: SOCIAL_PRESET,
					style: { look: id, align: 'end' },
					children: [tile, unknown, { ...tile, id: 'b' }]
				},
				ctx
			)!;
			if (body.kind !== 'social') throw Error('Missing social group');
			expect(body.group.align).toBe('end');
			for (const row of [true, false]) {
				const html = render(SocialIcons, { props: { group: body.group, row }, context }).body;
				expect(html).toContain(id === 'auto' ? 'solid-circle' : id);
				expect([...html.matchAll(/ href="([^"]+)"/g)].map((m) => m[1])).toEqual([
					href,
					unknown.content.uri,
					href
				]);
			}
		}
	);
	it('honours an explicit tile colour and ignores a future look without changing the source', () => {
		const node = {
			...tile,
			style: { look: 'future' },
			presentation: { ...tile.presentation, color: { r: 255, g: 252, b: 0 } }
		};
		const { item } = toLeaf(node, ctx)!;
		expect(item.cardData.color).toBe('fffc00');
		expect(item.cardData.look).toBeUndefined();
		expect(node.style.look).toBe('future');
		expect(foreground(item.cardData.color)).toBe('black');
		expect(foreground('000000')).toBe('white');
	});
});
