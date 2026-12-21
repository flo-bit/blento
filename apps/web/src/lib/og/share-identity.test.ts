import { FakeRepo } from '@atmo-dev/kit/page-editor/core';
import { afterEach, expect, it, vi } from 'vitest';
import { block, written } from '#lib/home/iterations/preview-content.ts';
import { starterView } from '#lib/home/iterations/starter.ts';
import { viewStory } from '#lib/components/qr/story.ts';
import type { PublishedWebsite } from '#lib/components/qr/website.ts';
import { openEditor } from '#lib/page-editor/document.ts';
import { EditorState } from '#lib/page-editor/editor.svelte.ts';
import { newGuest } from '#lib/page-editor/guest.ts';
import { layoutNode, cardImages, type OgNode } from './layouts.ts';
import { shareCard } from './share.ts';
import { recordStory as story } from './story-recorder.ts';

afterEach(() => vi.unstubAllGlobals());

const did = 'did:plc:aaaaaaaaaaaaaaaaaaaaaaaa';
const CID = 'bafyreie5737gdxlw5i64vzichcalba3z2v5n6icifvx5xytvske7mr3hpm';
const picture = `b${'x'.repeat(52)}`;
const avatar = { $type: 'blob', ref: { $link: picture }, size: 123, mimeType: 'image/webp' };
const thumb = (cid: string) => `https://cdn.bsky.app/img/feed_thumbnail/plain/${did}/${cid}@jpeg`;
type Node = Record<string, any>;
const link = (id: string, title: string) =>
	written(id, 'link', { href: `https://${id}.example/`, title });
const editor = (doc = newGuest()) =>
	new EditorState(openEditor(new FakeRepo(doc.did).host(), doc), async () => doc);
/** A published copy: confirmed records, so the editor has a first-publish Story for them. */
function published(doc: ReturnType<typeof newGuest>) {
	const copy = structuredClone(doc);
	copy.did = did as never;
	copy.site.value.home = `at://${did}/page.atmo.page/${copy.pages[0].rkey}` as never;
	copy.site.cid = CID;
	copy.pages[0].cid = CID;
	copy.site.value.name = 'Sample';
	copy.site.value.description = 'Profile';
	copy.site.value.icon = { image: avatar } as never;
	copy.tasks = [];
	return copy;
}

function drawn(node: OgNode, out: string[] = []) {
	if (node.type === 'image') out.push(node.src);
	if (node.type === 'container') node.children?.forEach((child) => drawn(child, out));
	return out;
}

const start = editor();
start.start('links');
start.setProfile(start.page, 'top');
const saved = published(start.doc);

/** The editor's own switches, an absent profile, and the older combined headers. */
const variants = {
	shown: true,
	pictureOff: false,
	profileOff: false,
	bothOff: false,
	noProfile: false,
	sectionHidden: false,
	legacyNone: false,
	legacyFloating: false,
	// A combined masthead shows the picture itself, with or without a profile section.
	legacyBar: true,
	legacyBarNoProfile: true,
	legacyBarPictureOff: false
} as const;
const modes = {
	/** One link: a fragment, so the previous card and Story. */
	fallback: [link('a', 'Alpha')],
	rows: [link('a', 'Alpha'), link('b', 'Beta'), link('c', 'Gamma')],
	/** Nothing to print but the identity. */
	bare: []
};

function page(variant: keyof typeof variants, mode: keyof typeof modes) {
	const control = editor(structuredClone(saved));
	if (/pictureOff|bothOff|PictureOff/.test(variant)) control.showPicture(control.page, false);
	if (/profileOff|bothOff/.test(variant)) control.setProfile(control.page, 'none');
	const doc = structuredClone(control.doc);
	const stored = doc.pages[0].value as Node;
	const profile = stored.sections.find(
		(node: Node) => node.content?.$type === 'page.atmo.content#profile'
	);
	const hidden = { ...profile, style: { ...profile.style, section: { hidden: true } } };
	stored.sections = [
		...(/noProfile|NoProfile/.test(variant)
			? []
			: [variant === 'sectionHidden' ? hidden : profile]),
		...(modes[mode].length ? [block('good', 'links', modes[mode])] : [])
	];
	if (variant.startsWith('legacy'))
		stored.theme = {
			header: {
				layout:
					variant === 'legacyNone' ? 'none' : variant === 'legacyFloating' ? 'floating' : 'bar'
			}
		};
	const { view } = starterView(doc, { media: (url) => url });
	return {
		doc,
		view,
		card: shareCard({ site: doc.site.value, page: stored }),
		owner: { did: view.did, title: view.title, view, avatar } as PublishedWebsite,
		first: {
			did: view.did,
			title: view.title,
			story: editor(doc).publishedDetails?.story
		} as PublishedWebsite
	};
}

it('shows the profile picture only where the page does, with or without a miniature', async () => {
	for (const [variant, visible] of Object.entries(variants) as [keyof typeof variants, boolean][])
		for (const mode of Object.keys(modes) as (keyof typeof modes)[]) {
			const id = `${variant} ${mode}`;
			const { view, card, owner, first } = page(variant, mode);
			expect([id, view.did]).toEqual([id, did]);
			// The same answer in the stored card, the first-publish Story and the owner's Story.
			expect([
				id,
				!!card.content.avatar,
				!!first.story?.avatar,
				!!viewStory(view, avatar).avatar
			]).toEqual([id, visible, visible, visible]);
			expect([id, !!first.story?.rows, !!viewStory(view, avatar).rows]).toEqual([
				id,
				mode === 'rows',
				mode === 'rows'
			]);
			// No automatic card, in any layout, draws or asks for a suppressed picture.
			for (const layout of ['auto', 'profile', 'links', 'bento', 'editorial', 'cover'] as const) {
				const chosen = shareCard(
					{ site: saved.site.value, page: page(variant, mode).doc.pages[0].value },
					layout
				);
				expect([id, layout, drawn(layoutNode(chosen)).includes(`avatar:${picture}`)]).toEqual([
					id,
					layout,
					visible && chosen.layout !== 'cover'
				]);
				expect([id, cardImages(chosen).some((ref) => ref.cid === picture)]).toEqual([
					id,
					visible && chosen.layout !== 'cover'
				]);
			}
			// The real exports: requested and drawn only when visible. Never the generated card
			// as a way around it.
			for (const website of [owner, first]) {
				const { words, pictures, network } = await story(website);
				expect([id, network]).toEqual([id, visible ? [thumb(picture)] : []]);
				expect([id, pictures.includes(thumb(picture))]).toEqual([id, visible]);
				expect([id, words.includes('Alpha')]).toEqual([
					id,
					mode !== 'bare' && !(visible && mode === 'fallback')
				]);
			}
		}
}, 120_000);

it('still prefers an uploaded sharing image, whatever the page shows', async () => {
	const image = `https://cdn.bsky.app/img/feed_fullsize/plain/${did}/${picture}@jpeg`;
	for (const variant of ['shown', 'profileOff', 'legacyNone'] as const) {
		const { owner, first } = page(variant, 'rows');
		for (const website of [owner, first]) {
			const { pictures, network } = await story({ ...website, image });
			expect(network).toEqual([image]);
			expect(pictures).toEqual([image]);
		}
	}
});

const profileRecord = (banner: string) => ({
	avatar: { cid: picture },
	banner: { cid: banner }
});
const generated = `https://atmo.page/${did}/og.jpg?v=0123456789abcdef01234567`;

it('decides Show picture from the profile itself, not from where the tile budget ends', async () => {
	const many = (count: number) =>
		block(
			'many',
			'links',
			Array.from({ length: count }, (_, i) => link(`l${i}`, `Link ${i}`))
		);
	for (const [id, order] of [
		['41 before', (profile: Node) => [many(41), profile]],
		['40 before', (profile: Node) => [many(40), profile]],
		['42 after', (profile: Node) => [profile, many(42)]]
	] as const) {
		for (const show of [false, true]) {
			const control = editor(structuredClone(saved));
			const stored = control.page.value as Node;
			const profile = stored.sections.find(
				(node: Node) => node.content?.$type === 'page.atmo.content#profile'
			);
			stored.sections = order(profile);
			const opened = editor(structuredClone(control.doc));
			if (!show) opened.showPicture(opened.page, false);
			const doc = structuredClone(opened.doc);
			const { view } = starterView(doc, { media: (url) => url });
			const card = shareCard({ site: doc.site.value, page: doc.pages[0].value });
			const first = editor(doc).publishedDetails?.story;
			expect([
				id,
				show,
				!!card.content.avatar,
				!!first?.avatar,
				!!viewStory(view, avatar).avatar
			]).toEqual([id, show, show, show, show]);
			expect(cardImages(card).some((ref) => ref.cid === picture)).toBe(show);
			for (const website of [
				{ did, title: view.title, view, avatar },
				{ did, title: view.title, story: first }
			] as PublishedWebsite[]) {
				const { pictures, network } = await story(website);
				expect([id, show, network.includes(thumb(picture))]).toEqual([id, show, show]);
				expect([id, show, pictures.includes(thumb(picture))]).toEqual([id, show, show]);
			}
		}
	}
}, 120_000);

it('uses the actor banner only for a profile the page shows', () => {
	const banner = `b${'n'.repeat(52)}`;
	const photo = `b${'p'.repeat(52)}`;
	const shot = {
		id: 'pic',
		kind: 'leaf',
		content: {
			$type: 'page.atmo.content#image',
			image: { $type: 'blob', ref: { $link: photo }, size: 1, mimeType: 'image/jpeg' },
			alt: ''
		}
	};
	const expected = {
		shown: true,
		// Show picture is about the avatar. The banner of a visible profile stays.
		pictureOff: true,
		profileOff: false,
		bothOff: false,
		noProfile: false,
		sectionHidden: false,
		legacyNone: false,
		legacyFloating: false
	} as const;
	for (const [variant, allowed] of Object.entries(expected) as [keyof typeof variants, boolean][])
		for (const mode of Object.keys(modes) as (keyof typeof modes)[]) {
			// No sections at all is the empty page, with its own default below.
			if (/noProfile/.test(variant) && mode === 'bare') continue;
			const { doc } = page(variant, mode);
			const source = {
				site: doc.site.value,
				page: doc.pages[0].value,
				profile: profileRecord(banner)
			};
			for (const layout of ['auto', 'profile', 'cover', 'links', 'bento'] as const) {
				const card = shareCard(source, layout);
				const id = `${variant} ${mode} ${layout}`;
				expect([id, !!card.content.banner]).toEqual([id, allowed]);
				if (!allowed) {
					expect([id, drawn(layoutNode(card)).join(' ')]).toEqual([
						id,
						expect.not.stringContaining(banner)
					]);
					expect([id, cardImages(card).some((ref) => ref.cid === banner)]).toEqual([id, false]);
					expect([id, card.layout]).not.toEqual([id, 'cover']);
				}
			}
			// A photo of the page is its own source: Cover takes it, never a hidden profile's banner.
			const pictured = structuredClone(doc.pages[0].value) as Node;
			pictured.sections.push(block('shots', 'links', [shot, link('x', 'One'), link('y', 'Two')]));
			const cover = shareCard({ ...source, page: pictured }, 'cover');
			expect(cover.layout).toBe('cover');
			expect(
				drawn(layoutNode(cover)).some((src) => src === `blob:${allowed ? banner : photo}`)
			).toBe(true);
		}
	// The historical default for a page with no sections at all.
	expect(
		shareCard(
			{ site: saved.site.value, page: { sections: [] }, profile: profileRecord(banner) },
			'profile'
		).content.banner
	).toEqual({ cid: banner });
});

it('never fills an owner Story with a generated card when the page hides its identity', async () => {
	for (const [variant, visible] of Object.entries(variants) as [keyof typeof variants, boolean][]) {
		// As the published page passes it: its own versioned generated card as `image`.
		const { view } = page(variant, 'bare');
		const website = {
			did,
			title: view.title,
			view: { ...view, shareImage: generated },
			avatar,
			image: generated
		} as PublishedWebsite;
		const all = await story(website);
		expect([variant, all.network]).toEqual([variant, visible ? [thumb(picture)] : []]);
		expect([variant, all.pictures]).toEqual([variant, visible ? [thumb(picture)] : []]);
		// When the visible picture itself cannot load, the generated card may stand in.
		// A suppressed page asks for nothing at all.
		const failing = await story(website, (url) => !url.includes('/feed_thumbnail/'));
		expect([variant, failing.network]).toEqual([
			variant,
			visible ? [thumb(picture), generated] : []
		]);
		expect([variant, failing.pictures]).toEqual([variant, visible ? [generated] : []]);
		// A real upload is not a generated card: one request, drawn as it is.
		const upload = `https://cdn.bsky.app/img/feed_fullsize/plain/${did}/${picture}@jpeg`;
		const custom = await story({ ...website, image: upload });
		expect([variant, custom.network, custom.pictures]).toEqual([variant, [upload], [upload]]);
	}
}, 120_000);
