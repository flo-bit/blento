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
