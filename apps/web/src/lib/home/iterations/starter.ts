/**
 * The homepage's starters as the records "Make it yours" hands to the editor, and those records as a
 * published page. The homepage draws what the editor opens and a publish would store: no preview
 * stylesheet, no layout identity, nothing the records do not carry.
 */
import type { PageNode } from '@atmo-dev/kit/page';
import type { PageDocument } from '@atmo-dev/kit/page-editor/core';
import { siteTheme } from '#lib/atmo/theme.ts';
import { bridgeCards } from '#lib/page/bridge/cards.ts';
import type { AnyNode } from '#lib/page/bridge/item.ts';
import { readHeader } from '#lib/page/header.ts';
import { leaves, pageSections } from '#lib/page/layout.ts';
import { detectPlatform, platformsData } from '#lib/page/platforms.ts';
import { createCardRegistry } from '#lib/page/registry.ts';
import type { Choice } from '#lib/page-editor/design/catalog.ts';
import type { AtmoView, ViewNode } from '#lib/page/types.ts';
import type { WebsiteData } from '#lib/types.ts';
import { applyLayout } from './apply-layout.ts';
import { copyLayout, type Copy } from './edit-draft.ts';
import { withUpdates } from './preview-feed.ts';
import { withPosts } from './preview-blog.ts';
import type { LayoutId } from './SwitcherLayouts.ts';
import type { Examples, Personal } from './personal.ts';

const str = (value: unknown) => (typeof value === 'string' && value ? value : undefined);

/** The exact records "Make it yours" stores: the layout's nodes, the theme, native settings. */
export async function starter(
	layout: LayoutId,
	choice: Choice,
	origin: string,
	load?: (url: string) => Promise<Blob>,
	personal?: Personal
): Promise<Copy> {
	const copy = await copyLayout(layout, choice, origin, load, personal);
	applyLayout(copy.doc, layout);
	return copy;
}

/** The starter's single page with local media and sample feed entries. */
export function starterView(
	doc: PageDocument,
	{ media, icon, entries }: { media: (url: string) => string; icon?: string; entries?: Examples }
): { view: AtmoView; data: WebsiteData; sample?: string } {
	const page = doc.pages[0].value;
	const site = doc.site.value as unknown as Record<string, unknown>;
	// What the draft still uploads, at the address the page can load it from.
	const todo = doc.tasks.map((task) =>
		task.kind === 'uploadImage' ? { ...task, url: media(task.url) } : task
	);
	const bridge = bridgeCards({
		lookThemes: { page: page.theme, site: site.theme },
		did: doc.did,
		todo,
		platformHex: (platform) => platformsData[platform]?.hex,
		detectPlatform,
		view: () => import('#lib/atmo/view/Bridged.svelte')
	});
	const stored = structuredClone((page.sections ?? []) as AnyNode[]);
	// A local link stands in for the upload until a save, as in the editor.
	for (const task of todo)
		if (task.kind === 'uploadImage') {
			const node = find(stored, task.node);
			const content = node?.content as { uri?: string } | undefined;
			const original = doc.tasks.find((t) => t.kind === 'uploadImage' && t.node === task.node);
			if (content && original?.kind === 'uploadImage' && content.uri === original.url)
				content.uri = task.url;
		}
	let sections: ViewNode[] = pageSections(stored, {
		cards: createCardRegistry(bridge.types),
		leaf: bridge.leaf,
		fallback: bridge.leaf
	});
	// Lists the server fills from an account: the sample entries the homepage stands in with.
	sections = withUpdates(sections, stored as PageNode[]);
	sections = withPosts(sections, stored as PageNode[]);
	let sample: string | undefined;
	if (entries)
		for (const leaf of leaves(sections)) {
			if (!entries[leaf.id] && leaf.body.kind === 'list' && leaf.body.entries?.length) {
				if (leaf.id === 'preview-stream') sample = 'Example posts';
				if (leaf.id === 'preview-posts') sample = 'Example articles';
			}
			if (entries[leaf.id] && leaf.body.kind === 'list')
				leaf.body = { ...leaf.body, entries: entries[leaf.id] };
		}

	const name = str(site.name) ?? '';
	const title = str(page.title);
	const data = {
		page: 'blento.self',
		did: doc.did,
		handle: doc.did,
		publication: {
			name,
			description: str(site.description),
			icon: icon ? { objectUrl: icon } : undefined,
			preferences: {
				profilePosition: sections.find((node) => node.type === 'profile')?.position ?? 'side',
				hideProfileSection: !sections.some((node) => node.type === 'profile')
			}
		},
		profile: { did: doc.did, handle: doc.did },
		additionalData: {},
		updatedAt: 0
	} as unknown as WebsiteData;
	const header = readHeader(page.theme);
	return {
		data,
		...(sample && { sample }),
		view: {
			did: doc.did,
			handle: doc.did,
			migrated: true,
			base: '',
			title: title ? `${title} · ${name}` : name,
			description: str(site.description) ?? '',
			theme: siteTheme(site.theme, page.theme),
			navigation: [],
			...(header && { header }),
			sections,
			empty: false
		}
	};
}

function find(nodes: AnyNode[], id: string): AnyNode | undefined {
	for (const node of nodes) {
		if (node.id === id) return node;
		const inner = Array.isArray(node.children) && find(node.children as AnyNode[], id);
		if (inner) return inner;
	}
}
