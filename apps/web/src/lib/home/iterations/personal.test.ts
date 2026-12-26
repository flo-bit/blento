import { describe, it, expect, vi } from 'vitest';
import { blankDocument } from '@atmo-dev/kit/page-editor/core';
import { importTrial } from '#lib/page-editor/guest.ts';
import { layouts } from './SwitcherLayouts.ts';
import { layoutDefault } from './preview-choice.ts';
import { issues, layoutDocument } from './edit-draft.ts';
import { starter, starterView } from './starter.ts';
import { ownPosts, personalize, type Personal } from './personal.ts';
import { TemplateSession } from './personal.svelte.ts';
import { requestStarter, takeStarter } from './intent.ts';
import { examples } from './examples.ts';
import type { PageNode } from '@atmo-dev/kit/page';
const origin = 'https://atmo.page';
const did = 'did:plc:aaaaaaaaaaaaaaaaaaaaaaaa';
const cid = 'bafkreicddtwwsfvcuinbk3ryoanp4vn3274is2p3x7cw277athkh6jsuma';
const rich: Personal = {
	did,
	name: 'River',
	description: 'Photographer',
	handle: 'river.example',
	music: 'recentTealFMPlays',
	events: [{ kind: 'link', href: 'https://atmo.rsvp/show', title: 'Opening' }],
	blog: [{ kind: 'link', href: 'https://blog.example', title: 'My Essay' }],
	posts: [
		{
			kind: 'post',
			post: {
				uri: `at://${did}/app.bsky.feed.post/hello`,
				author: { did, handle: 'river.example' },
				record: {
					text: 'New work',
					createdAt: '2026-03-01T10:00:00Z',
					embed: {
						$type: 'app.bsky.embed.images',
						images: [
							{
								image: { $type: 'blob', ref: { $link: cid }, mimeType: 'image/jpeg', size: 1024 },
								alt: 'Beach'
							}
						]
					}
				}
			} as never
		}
	]
};
const load = async () => new Blob(['sample'], { type: 'image/webp' });
describe('personalized templates', () => {
	it.each(layouts.map((l) => l.id))(
		'keeps %s editable and valid without changing later guest copies',
		async (layout) => {
			const choice = layoutDefault(layout);
			const guest = layoutDocument(layout, choice, origin);
			const doc = layoutDocument(layout, choice, origin);
			const entries = personalize(doc, layout, rich);
			const { view } = starterView(doc, { media: (s) => s, entries });
			expect(doc.site.value.name).toBe('River');
			expect(issues(doc)).toEqual([]);
			if (layout === 'feed') expect(JSON.stringify(view.sections)).toContain('New work');
			if (layout === 'blog' || layout === 'links')
				expect(JSON.stringify(view.sections)).toContain('My Essay');
			if (layout === 'links') expect(JSON.stringify(view.sections)).toContain('Opening');
			const copy = await starter(layout, choice, origin, load, rich);
			const draft = importTrial(copy.doc, blankDocument(did, '3lcqwrgw7yy22'));
			expect(draft.did).toBe(did);
			expect(copy.doc.pages[0].value.sections?.map((s) => s.id)).toEqual(
				guest.pages[0].value.sections?.map((s) => s.id)
			);
			expect(layoutDocument(layout, choice, origin).pages[0].value.sections).toEqual(
				guest.pages[0].value.sections
			);
		}
	);
	it('only replaces available photos and never imports reposted media', () => {
		const doc = layoutDocument('gallery', layoutDefault('gallery'), origin);
		personalize(doc, 'gallery', rich);
		expect(doc.tasks).toHaveLength(5);
		expect(JSON.stringify(doc)).toContain(cid);
		expect(ownPosts('did:web:elsewhere.example', rich.posts!)).toEqual([]);
		expect(ownPosts(did, rich.posts!)).toHaveLength(1);
	});
	it('does not fetch for blank, isolates failures, deduplicates reads and ignores retired responses', async () => {
		let resolve!: (data: Personal) => void;
		const delayed = new Promise<Personal>((done) => (resolve = done));
		const load = vi.fn(async (_did: string, kind: string) => {
			if (kind === 'blog') throw Error('offline');
			return delayed;
		});
		const old = new TemplateSession(did, load);
		await old.prepare('blank');
		expect(load).not.toHaveBeenCalled();
		const one = old.prepare('magazine');
		const two = old.prepare('feed');
		expect(load).toHaveBeenCalledTimes(2);
		old.close();
		resolve(rich);
		await Promise.all([one, two]);
		expect(old.data).toEqual({});
		const next = new TemplateSession('did:web:new.example', async () => {
			throw Error('offline');
		});
		await next.prepare('grid');
		expect(next.data).toEqual({});
	});
	it('uses explicit website and social links without loading unnecessary feeds', async () => {
		const data = {
			...rich,
			website: 'https://studio.example',
			description: 'See https://events.example https://github.com/river'
		};
		const load = vi.fn(async () => ({}));
		await new TemplateSession(did, load).prepare('links', data);
		expect(load).not.toHaveBeenCalled();
		const doc = layoutDocument('links', layoutDefault('links'), origin);
		personalize(doc, 'links', data);
		const stored = JSON.stringify(doc.pages[0]);
		for (const url of [
			'https://bsky.app/profile/river.example',
			'https://studio.example',
			'https://events.example',
			'https://github.com/river'
		])
			expect(stored).toContain(url);
	});
	it('identifies only remaining examples and drops the warning after a manual edit', () => {
		const doc = layoutDocument('links', layoutDefault('links'), origin);
		personalize(doc, 'links', rich);
		const section = doc.pages[0].value.sections!.at(-1) as PageNode;
		expect(examples(section, doc)).toBe('Page source');
		const card = section.children!.at(-1) as PageNode;
		if (card.content?.$type === 'page.atmo.content#link') card.content.uri = 'https://mine.example';
		expect(examples(section, doc)).toBe('');
	});
	it('does not pass a navigation choice across accounts or replay it', () => {
		requestStarter(did, 'links', layoutDefault('links'));
		expect(takeStarter('did:web:new.example')).toBeUndefined();
		expect(takeStarter(did)).toBeUndefined();
	});
});
