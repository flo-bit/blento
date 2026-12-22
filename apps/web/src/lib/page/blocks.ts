import { musicPlayers } from './cards/music/address.ts';
import { localProjects } from './projects.ts';
import type { PageNode } from '@atmo-dev/kit/page';
import {
	BookOpen,
	Clock,
	FolderKanban,
	Columns2,
	GalleryHorizontal,
	Globe,
	Heart,
	IdCard,
	Images,
	Layers,
	ListCollapse,
	Megaphone,
	Milestone,
	Minus,
	PanelTop,
	Quote,
	RectangleHorizontal,
	Sticker,
	Users,
	type IconNode
} from '@sketchyicons/svelte';

// A block is a presentation of a standard vertical flow. Children remain ordinary
// page nodes (including uploads), readable by clients that don't know the preset.
function block(family: string, name: string, icon: IconNode, accept: readonly string[] = []) {
	return {
		family,
		name,
		icon,
		accept,
		view: 'flow',
		canvas: 'Block',
		cards: accept.length ? 'opt-in' : 'none',
		create: [{ preset: 'links' }]
	} as const;
}

export const blocks = {
	hero: block('story', 'Hero', PanelTop),
	split: block('story', 'Split', Columns2),
	// One ordinary card as the whole section. Its picker and editor own the single child.
	card: block('card', 'Card', RectangleHorizontal),
	gallery: block('media', 'Gallery', Images, ['image', 'grain-gallery', 'liveFeed']),
	carousel: block('media', 'Carousel', GalleryHorizontal, [
		'liveFeed',
		'grain-gallery',
		'link',
		'button',
		'image',
		'text',
		'section',
		'bigsocial',
		'clock',
		'countdown',
		'youtubeVideo',
		...musicPlayers,
		'blueskyPost',
		'video',
		'gif'
	]),
	collage: block('studio', 'Collage', Layers),
	zine: block('studio', 'Zine', BookOpen),
	stickers: block('stickers', 'Stickers', Sticker),
	accordion: block('story', 'Accordion', ListCollapse),
	timeline: block('story', 'Timeline', Milestone),
	marquee: block('media', 'Marquee', Megaphone, ['text', 'section', 'image', 'link', 'button']),
	quote: block('basics', 'Quote', Quote),
	divider: block('basics', 'Divider', Minus),
	neighbors: block('community', 'Neighbors', Users),
	buttons: block('community', 'Website buttons', IdCard),
	webring: block('community', 'Webring', Globe),
	guestbook: block('community', 'Guestbook', Heart),
	projects: block('projects', 'Projects', FolderKanban),
	now: block('community', 'Now', Clock, [
		'text',
		'link',
		'statusphere',
		'listenbrainzNowPlaying',
		'latestPost',
		'recentTealFMPlays',
		'recentRockskyPlays'
	])
} as const;
export type BlockKind = keyof typeof blocks;
export function isBlock(kind: unknown): kind is BlockKind {
	return (
		typeof kind === 'string' &&
		(kind !== 'projects' || localProjects) &&
		Object.hasOwn(blocks, kind)
	);
}

export type BlockOptions = Record<string, unknown>;
/** Untrusted extension fields, never HTML or CSS. Each view reads only its own validated options. */
export function blockOptions(node: PageNode | { style?: unknown }): BlockOptions {
	const value = (node.style as { block?: unknown } | undefined)?.block;
	return value && typeof value === 'object' && !Array.isArray(value) ? (value as BlockOptions) : {};
}
export function patchBlock(node: PageNode, patch: BlockOptions): PageNode {
	const block = { ...blockOptions(node), ...patch };
	for (const key of Object.keys(block)) if (block[key] === undefined) delete block[key];
	const style = { ...node.style, block };
	return { ...node, style };
}
