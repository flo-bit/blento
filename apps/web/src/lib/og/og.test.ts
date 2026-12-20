import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { describe, expect, it } from 'vitest';
import { autoLayout, fits, LAYOUTS, pickLayout } from './card.ts';
import { fixtures } from './fixtures.ts';
import { cardImages, clean, layoutNode, plain } from './layouts.ts';
import { localAssets } from './local-assets.ts';
import { renderPreviews } from './preview.ts';
import { readShare } from './read.ts';
import { renderShareCard, withoutImages } from './render.ts';
import { shareCard, shareUrl, shareVersion } from './share.ts';
import { shareTheme } from './theme.ts';

const require = createRequire(import.meta.url);
const bundle = (name: string) =>
	JSON.parse(
		readFileSync(require.resolve(`@atmo-dev/kit/page/fixtures/${name}/bundle.json`), 'utf8')
	) as {
		did: string;
		handle: string;
		records: { uri: string; value: Record<string, unknown> }[];
	};
const value = (b: ReturnType<typeof bundle>, collection: string, rkey?: string) =>
	b.records.find((r) => r.uri.includes(`/${collection}/`) && (!rkey || r.uri.endsWith(`/${rkey}`)))
		?.value;
const blob = (cid: string, mimeType = 'image/jpeg') => ({
	$type: 'blob',
	ref: { $link: cid },
	mimeType,
	size: 1000
});
const CID = (c: string) => `bafkrei${c.repeat(52)}`;

it('draws just the public layout for a first review, including a site with no photos', async () => {
	const assets = localAssets(() => undefined);
	for (const shareCard of [undefined, 'editorial']) {
		const source = {
			site: { name: 'Paper Zoo', description: 'Prints', theme: { shareCard } },
			page: {}
		};
		const result = await renderPreviews(source, assets, true);
		expect(result.images).toHaveLength(1);
		expect(result.images[0].layout).toBe(shareCard ?? 'profile');
		expect(result.images[0].src).toMatch(/^data:image\/jpeg;base64,\/9j/);
	}
});

describe('reading a page', () => {
	it('takes cards from the stored page, not from anyone else', () => {
		const b = bundle('bento');
		const site = value(b, 'page.atmo.site')!;
		const content = readShare({ site, page: value(b, 'page.atmo.page'), handle: b.handle });
		expect(content.name).toBe('jd hartley');
		expect(content.address).toBe('@jdhr.tl');
		expect(content.tiles.length).toBeGreaterThanOrEqual(4);
		expect(content.gridTiles).toBeGreaterThanOrEqual(4);
		expect(autoLayout(content)).toBe('bento');
		// Every picture is a blob of the owner's repository.
		for (const ref of [...content.photos, content.avatar].filter(Boolean))
			expect(ref!.cid).toMatch(/^b[a-z2-7]+$/);
	});

	it('a link list is shown as links', () => {
		const b = bundle('linktree');
		const content = readShare({
			site: value(b, 'page.atmo.site'),
			page: value(b, 'page.atmo.page')
		});
		expect(autoLayout(content)).toBe('links');
		expect(content.links.map((l) => l.title)).toContain('Print shop');
		// The contact card (`data:text/vcard`) is not a link to show.
		expect(content.links.some((l) => l.host === '')).toBe(false);
	});

	it('a subpage has its own title; an item page its document', () => {
		const b = bundle('multipage');
		const site = value(b, 'page.atmo.site')!;
		const about = readShare({ site, page: value(b, 'page.atmo.page', '3mfx2cccccc2b') });
		expect(about.title).toBe('About');
		const post = readShare({
			site,
			page: value(b, 'page.atmo.page', '3mfx2cccccc2d'),
			document: {
				title: 'Why I moved',
				description: 'Owning it.',
				publishedAt: '2026-11-20T09:00:00Z'
			}
		});
		expect(post.title).toBe('Why I moved');
		expect(post.article?.date).toBe('20 Nov 2026');
		expect(autoLayout(post)).toBe('editorial');
		expect(autoLayout({ ...post, article: { cover: { cid: CID('c') } } })).toBe('cover');
	});

	it('ignores blobs that are not pictures, stickers and links that are not web links', () => {
		const content = readShare({
			site: { name: 'A' },
			page: {
				sections: [
					{
						id: 'a',
						kind: 'leaf',
						content: { $type: 'page.atmo.content#image', image: blob(CID('a'), 'image/svg+xml') }
					},
					{
						id: 'b',
						kind: 'leaf',
						preset: 'page-sticker',
						content: { $type: 'page.atmo.content#image', image: { image: blob(CID('b')) } }
					},
					{
						id: 'c',
						kind: 'leaf',
						content: { $type: 'page.atmo.content#link', uri: 'javascript:alert(1)', title: 'x' }
					},
					{
						id: 'd',
						kind: 'leaf',
						content: { $type: 'page.atmo.content#image', image: { image: blob('not-a-cid') } }
					}
				]
			}
		});
		expect(content.photos).toEqual([]);
		expect(content.links.every((l) => l.host === '')).toBe(true);
	});

	it('omits hidden sections, their children and detached backgrounds, regardless of record order', () => {
		const image = (letter: string) => ({
			$type: 'page.atmo.content#image',
			image: blob(CID(letter))
		});
		const background = (letter: string, target: string) => ({
			id: `photo-${letter}`,
			preset: 'section-photo',
			content: image(letter),
			style: { sectionPhoto: { target } }
		});
		const content = readShare({
			site: {},
			page: {
				sections: [
					background('a', 'draft'),
					{
						id: 'draft',
						preset: 'hero',
						style: { section: { hidden: true } },
						children: [
							{ content: image('b') },
							{ content: { $type: 'page.atmo.content#text', text: 'Not for the preview' } }
						]
					},
					{ id: 'published', content: { $type: 'page.atmo.content#text', text: 'Visible' } },
					background('c', 'published'),
					background('d', 'removed')
				]
			}
		});
		expect(content.hero).toBeUndefined();
		expect(content.photos).toEqual([{ cid: CID('c') }]);
		expect(content.tiles).toEqual([{ kind: 'text', text: 'Visible' }]);
	});

	it('hides the picture where the page hides it', () => {
		const content = readShare({
			site: { name: 'A', icon: { image: blob(CID('i')) } },
			page: {
				sections: [
					{
						id: 'p',
						kind: 'leaf',
						content: { $type: 'page.atmo.content#profile' },
						style: { hidePicture: true }
					}
				]
			}
		});
		expect(content.avatar).toBeUndefined();
	});
});

describe('choosing a layout', () => {
	it('keeps an explicit choice only when the page has what it needs', () => {
		const content = fixtures.find((f) => f.id === 'linkinbio')!.content;
		expect(pickLayout('links', content)).toBe('links');
		expect(pickLayout('gallery', content)).toBe(autoLayout(content));
		expect(pickLayout('nonsense', content)).toBe(autoLayout(content));
	});

	it('every fixture has a layout that fits, and Profile and Editorial always fit', () => {
		for (const { content } of fixtures) {
			expect(fits(autoLayout(content), content)).toBe(true);
			expect(fits('profile', content) && fits('editorial', content)).toBe(true);
		}
	});
});

describe('the card', () => {
	it('uses the site theme', () => {
		const t = shareTheme({
			preset: 'minimal-1',
			scheme: 'dark',
			headingFont: { family: 'Source Serif 4', generic: 'serif' },
			cardRadius: 'none',
			designFinish: { weight: 800, texture: 'grid', border: 2, shadow: 'block' }
		});
		expect(t).toMatchObject({
			dark: true,
			heading: 'source-serif-4',
			radius: 0,
			headingWeight: 800,
			texture: 'grid',
			border: 2,
			shadow: 'block'
		});
	});

	it('has a stable version that follows its content and the template', async () => {
		const b = bundle('bento');
		const source = { site: value(b, 'page.atmo.site'), page: value(b, 'page.atmo.page') };
		const a = await shareVersion(shareCard(source));
		expect(await shareVersion(shareCard(structuredClone(source)))).toBe(a);
		expect(await shareVersion(shareCard(source, 'profile'))).not.toBe(a);
		expect(shareUrl('https://atmo.page', b.did, '/', a)).toBe(
			`https://atmo.page/${b.did}/og.jpg?v=${a}`
		);
		expect(shareUrl('https://atmo.page', b.did, '/blog/x', a)).toContain('p=%2Fblog%2Fx');
	});

	it('cleans text for the card fonts', () => {
		expect(clean('Hi 🐢 there\u202e!')).toBe('Hi there!');
		expect(plain('## Title with **bold** and [a link](https://x.y)')).toBe(
			'Title with bold and a link'
		);
	});

	it('draws images only from the content', () => {
		for (const { content, theme } of fixtures)
			for (const layout of LAYOUTS.filter((l) => fits(l, content))) {
				const refs = cardImages({ layout, content, theme });
				const known = new Set(
					[content.avatar, content.banner, content.hero, content.article?.cover, ...content.photos]
						.concat(
							content.tiles.flatMap((t) =>
								t.kind === 'photo' ? [t.image] : t.kind === 'link' ? [t.image] : []
							)
						)
						.filter(Boolean)
						.map((r) => r!.cid)
				);
				for (const ref of refs) expect(known.has(ref.cid)).toBe(true);
				expect(JSON.stringify(layoutNode({ layout, content, theme }))).not.toMatch(/https?:/);
			}
	});

	it('leaves out pictures that fail and chooses again', () => {
		const fixture = fixtures.find((f) => f.id === 'photographer')!;
		const card = { layout: 'gallery' as const, ...fixture };
		const all = new Set(cardImages(card).map((r) => `blob:${r.cid}`));
		const without = withoutImages(card, all);
		expect(without.content.photos).toEqual([]);
		expect(without.layout).not.toBe('gallery');
	});
});

describe('rendering', () => {
	const assets = localAssets((cid) => {
		try {
			return readFileSync(new URL(`../../../static/home/${cid}`, import.meta.url));
		} catch {
			return undefined;
		}
	});
	const size = (bytes: Uint8Array) => {
		// JPEG SOF0/SOF2: height and width.
		for (let i = 2; i < bytes.length - 9;) {
			const marker = bytes[i + 1];
			if (marker === 0xc0 || marker === 0xc2)
				return [(bytes[i + 7] << 8) | bytes[i + 8], (bytes[i + 5] << 8) | bytes[i + 6]];
			i += 2 + ((bytes[i + 2] << 8) | bytes[i + 3]);
		}
	};

	it.each(fixtures.map((f) => [f.id, f] as const))('%s: a 1200 × 630 JPEG', async (_, fixture) => {
		const bytes = await renderShareCard(
			{ layout: autoLayout(fixture.content), content: fixture.content, theme: fixture.theme },
			assets
		);
		expect(bytes[0]).toBe(0xff);
		expect(size(bytes)).toEqual([1200, 630]);
		expect(bytes.length).toBeLessThan(400_000);
	});

	it('a picture that does not decode does not break the card', async () => {
		const broken = localAssets(() => new Uint8Array([0x89, 0x50, 0x4e, 0x47, 1, 2, 3]));
		const fixture = fixtures.find((f) => f.id === 'photographer')!;
		const bytes = await renderShareCard({ layout: 'gallery', ...fixture }, broken);
		expect(size(bytes)).toEqual([1200, 630]);
	});
});
