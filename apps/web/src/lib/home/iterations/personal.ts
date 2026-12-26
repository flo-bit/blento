import { isCid } from '@atcute/lexicons/syntax';
import type { PageDocument } from '@atmo-dev/kit/page-editor/core';
import type { PageNode } from '@atmo-dev/kit/page';
import { toFitPost } from '#lib/page/cards/fit/adapt.ts';
import { withFeed } from '#lib/page/feed.ts';
import type { ListEntry } from '#lib/page/types.ts';
import { profileLinks } from '#lib/page-editor/starter.ts';
import { written } from './preview-content.ts';
import type { LayoutId } from './SwitcherLayouts.ts';

export type Identity = {
	did: string;
	handle?: string;
	name?: string;
	description?: string;
	avatar?: string;
	website?: string;
};
type Link = Extract<ListEntry, { kind: 'link' }>;
export type Personal = Identity & {
	posts?: Extract<ListEntry, { kind: 'post' }>[];
	media?: Extract<ListEntry, { kind: 'post' }>[];
	blog?: Link[];
	events?: Link[];
	music?: 'recentTealFMPlays' | 'recentRockskyPlays';
};
export type Examples = Record<string, ListEntry[]>;
export function templateLinks(data: Identity) {
	const links = profileLinks(data.handle, `${data.website ?? ''} ${data.description ?? ''}`).filter(
		(url) => url.length <= 1000
	);
	const social = links[0]?.startsWith('https://bsky.app/profile/') ? links.shift() : undefined;
	const first = links[0];
	const index = links.findIndex((url) => new URL(url).hostname === 'github.com');
	const github = index < 0 ? undefined : links.splice(index, 1)[0];
	return { social, first, github, links };
}
const plain = (value: unknown, limit = 300) =>
	typeof value === 'string' ? Array.from(value.trim()).slice(0, limit).join('') : '';
const escape = (text: string) => text.replace(/([\\`*_{}[\]()<>#+!|~])/g, '\\$1');

export function ownPosts(did: string, entries: ListEntry[]) {
	return entries.filter((entry): entry is Extract<ListEntry, { kind: 'post' }> => {
		if (entry.kind !== 'post') return false;
		const { post } = entry;
		const record = post.record as { reply?: unknown };
		const fit = toFitPost(post);
		return (
			!!fit &&
			!fit.sensitive &&
			post.author?.did === did &&
			post.uri.startsWith(`at://${did}/app.bsky.feed.post/`) &&
			!record?.reply
		);
	});
}

// A real image record, not a hotlink or an upload of a third party's bytes. Only use
// the author's own blobs from the original record, never quoted or reposted media.
function photos(posts: Personal['posts']) {
	const seen = new Set<string>();
	return (posts ?? []).flatMap(({ post }) => {
		const record = post.record as {
			text?: string;
			embed?: {
				$type: string;
				images?: {
					image?: { $type: string; ref?: { $link: string }; size: number; mimeType: string };
					alt?: string;
				}[];
			};
		};
		if (record.embed?.$type !== 'app.bsky.embed.images' || !Array.isArray(record.embed.images))
			return [];
		return record.embed.images.flatMap((row) => {
			const { image, alt } = row ?? {};
			const cid = image?.ref?.$link;
			if (
				!image ||
				image.$type !== 'blob' ||
				!isCid(cid) ||
				seen.has(cid) ||
				!Number.isSafeInteger(image.size) ||
				image.size <= 0 ||
				!/^image\/(jpeg|webp|png|gif)$/.test(image.mimeType)
			)
				return [];
			seen.add(cid);
			return [
				{
					image: { $type: 'blob', ref: { $link: cid }, size: image.size, mimeType: image.mimeType },
					alt: plain(alt, 500),
					text: plain(record.text)
				}
			];
		});
	});
}

/** Runs only on fresh layoutDocument copies. No reactive writes into editor state. */
export function personalize(doc: PageDocument, layout: LayoutId, data: Personal): Examples {
	const entries: Examples = {};
	const name =
		plain(data.name, 64) || (data.handle === 'handle.invalid' ? '' : plain(data.handle, 64));
	const bio = plain(data.description, 300);
	if (name) doc.site.value.name = name;
	if (bio) doc.site.value.description = bio;
	if (layout === 'blank') return entries;
	const nodes = new Map<string, PageNode>();
	function walk(list: PageNode[]) {
		for (const n of list) {
			nodes.set(n.id.replace(/^preview-/, ''), n);
			if (n.children) walk(n.children as PageNode[]);
		}
	}
	walk(doc.pages[0].value.sections as PageNode[]);
	function text(id: string, value?: string, formatted = false) {
		const n = nodes.get(id);
		if (n?.content?.$type === 'page.atmo.content#text' && value)
			n.content.text = !formatted && n.content.format === 'markdown' ? escape(value) : value;
	}
	for (const id of ['name-atmo', 'name-page', 'print-title', 'essay-title', 'blog-title', 'name'])
		text(id, name);
	for (const id of [
		'what',
		'intro',
		'deck',
		'print-text',
		'essay-text',
		'notebook',
		'blog-description',
		'about'
	])
		text(id, bio);
	if (name) text('byline', `# ${escape(name)}${bio ? `\n\n${escape(bio)}` : ''}`, true);
	if (data.posts?.length) entries['preview-stream'] = data.posts.slice(0, 3);
	if (data.blog?.length) entries['preview-posts'] = data.blog.slice(0, 5);
	const { links, social, first, github } = templateLinks(data);
	function link(id: string, href?: string, title?: string) {
		const n = nodes.get(id);
		if (!n || !href || href.length > 1000) return;
		const label = title || new URL(href).hostname.replace(/^www\./, '');
		n.content = written(id, id === 'ride' ? 'button' : 'link', { href, title: label, text: label })
			.content as PageNode['content'];
	}
	if (layout === 'grid') link('ride', first ?? social, first ? undefined : 'Bluesky');
	if (layout === 'links') {
		link('bluesky', social, 'Bluesky');
		if (github) link('github', github, 'GitHub');
		for (const [id, kind] of [
			['apps', 'blog'],
			['protocol', 'events']
		] as const) {
			const n = nodes.get(id);
			if (links.length) link(id, links.shift());
			else if (n && data[kind]?.length) {
				const feed = withFeed(
					{
						id: n.id,
						kind: 'container',
						preset: 'list',
						layout: { $type: 'page.atmo.layout#flow' }
					},
					{
						sources: [{ kind, count: 1 }],
						count: 1
					}
				);
				delete n.content;
				Object.assign(n, feed);
				entries[n.id] = data[kind].slice(0, 1);
			}
		}
		if (!github) link('github', links.shift());
	}
	if (layout === 'music' && data.music) {
		const album = nodes.get('album')!;
		const next = written('album', data.music, {});
		nodes.get('release')!.children = (nodes.get('release')!.children as PageNode[]).map((n) =>
			n === album ? ({ ...next, placement: n.placement } as PageNode) : n
		) as typeof album.children;
		text(
			'liner',
			`## Recent plays\n\n${data.music === 'recentTealFMPlays' ? 'teal.fm' : 'Rocksky'}`,
			true
		);
	}
	const images = photos(
		layout === 'strip' || layout === 'magazine' ? data.posts : (data.media ?? data.posts)
	);
	const replaced = new Set<string>();
	for (const task of doc.tasks) {
		if (task.kind !== 'uploadImage' || task.field !== 'content.image') continue;
		const card = nodes.get(task.node.replace(/^preview-/, ''));
		const item = images[replaced.size];
		if (!card || !item) continue;
		card.content = {
			$type: 'page.atmo.content#image',
			image: item.image,
			alt: item.alt
		} as PageNode['content'];
		delete card.presentation;
		delete card.label;
		replaced.add(task.node);
		if (layout === 'mosaic')
			text(
				['lily', 'stairs', 'water', 'print-credit'][replaced.size - 1],
				`**0${replaced.size}**  ${escape(item.alt || item.text)}`,
				true
			);
	}
	doc.tasks = doc.tasks.filter((task) => !replaced.has(task.node));
	const notes = (data.posts ?? []).flatMap(({ post }) => {
		const record = post.record as { text?: string; createdAt?: string };
		const value = plain(record.text);
		return value ? [{ title: plain(record.createdAt).slice(0, 10), description: value }] : [];
	});
	const stories = [...(data.blog ?? []), ...notes];
	if (layout === 'magazine')
		stories.slice(0, 3).forEach((story, i) => {
			text(`story-${i}-title`, plain(story.title, 100));
			text(
				`story-${i}-text`,
				plain(story.description) || ('href' in story ? String(story.href) : '')
			);
		});
	if (layout === 'strip') {
		['paint', 'fold', 'island'].forEach((id, i) => {
			text(`${id}-date`, notes[i]?.title);
			text(`${id}-entry`, notes[i]?.description);
		});
		if (replaced.size)
			text(
				'credits',
				replaced.size === 2
					? `Photos: ${escape(name || data.did)}`
					: `First photo: ${escape(name || data.did)}. Second photo: [Laura Desjardins](https://unsplash.com/photos/qAVqFvESw6I).`,
				true
			);
	}
	if (layout === 'carousel' || layout === 'essay') {
		(layout === 'carousel' ? ['repeat', 'mirror'] : ['note']).forEach((id, i) => {
			const item = images[layout === 'carousel' ? i + 1 : 5];
			const story = data.blog?.[i];
			text(`${id}-title`, plain(item?.alt || story?.title || (item && `0${i + 2}`), 80));
			text(`${id}-text`, item?.text || plain(story?.description || story?.href) || item?.alt);
		});
	}
	return entries;
}
