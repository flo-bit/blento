/**
 * The homepage's starters as the records "Make it yours" hands to the editor, and those records as a
 * published page. The homepage draws what the editor opens and a publish would store: no preview
 * stylesheet, no layout identity, nothing the records do not carry.
 */
import type { PageNode } from '@atmo-dev/kit/page';
import { listOf, pageHref, route } from '@atmo-dev/kit/page';
import type { PageDocument } from '@atmo-dev/kit/page-editor/core';
import { siteTheme } from '#lib/atmo/theme.ts';
import { bridgeCards } from '#lib/page/bridge/cards.ts';
import type { AnyNode } from '#lib/page/bridge/item.ts';
import { readHeader } from '#lib/page/header.ts';
import { leaves, pageSections } from '#lib/page/layout.ts';
import { detectPlatform, platformsData } from '#lib/page/platforms.ts';
import { createCardRegistry } from '#lib/page/registry.ts';
import { photoLeaf } from '#lib/page-blocks/story/story.ts';
import type { Choice } from '#lib/page-editor/design/catalog.ts';
import type { AtmoView, DocumentData, NavItem, ViewNode } from '#lib/page/types.ts';
import type { WebsiteData } from '#lib/types.ts';
import { applyLayout } from './apply-layout.ts';
import { copyLayout, type Copy } from './edit-draft.ts';
import { withUpdates } from './preview-feed.ts';
import { withPosts } from './preview-blog.ts';
import type { LayoutId } from './SwitcherLayouts.ts';

const PAGE = 'page.atmo.page';
const str = (value: unknown) => (typeof value === 'string' && value ? value : undefined);

/** The exact records "Make it yours" stores: the layout's nodes, the theme, native settings. */
export async function starter(
	layout: LayoutId,
	choice: Choice,
	origin: string,
	load?: (url: string) => Promise<Blob>
): Promise<Copy> {
	const copy = await copyLayout(layout, choice, origin, load);
	applyLayout(copy.doc, layout);
	return copy;
}

/** The published view of a starter's page at `path`, as `loadView` builds it for a stored site. */
export function starterView(
	doc: PageDocument,
	path: string,
	{
		media,
		link,
		icon,
		postHref,
		post
	}: {
		/** The address a pending upload shows at, in place of the one in the draft. */
		media: (url: string) => string;
		/** The address of a site path (`/`, `/toucan`) where this page is shown. */
		link: (path: string) => string;
		/** The site icon's address, for an icon the draft keeps as bytes. */
		icon?: string;
		postHref?: (slug: string) => string;
		/** The sample post an item page shows, by its record key. */
		post?: (rkey: string, back?: { href: string; label: string }) => DocumentData | null;
	}
): { view: AtmoView; data: WebsiteData } | undefined {
	const entries = doc.pages.map(({ rkey, value }) => ({
		uri: `at://${doc.did}/${PAGE}/${rkey}`,
		value: value as unknown as Record<string, unknown>
	}));
	const home = String(doc.site.value.home);
	const match = route(entries, home, path);
	if (!match) return;
	const page = match.page.value;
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
	if (postHref) sections = withPosts(sections, stored as PageNode[], postHref);
	if (post)
		for (const leaf of leaves(sections))
			if (leaf.body.kind === 'document') {
				const back = listOf(entries, home, '', match.page.uri);
				leaf.body.document = post(
					match.params.rkey ?? '',
					back && { href: link(back.href), label: back.label }
				);
			}

	const navigation: NavItem[] = [];
	const here = pageHref(entries, home, '', match.page.uri);
	for (const item of (Array.isArray(site.navigation) ? site.navigation : []) as Record<
		string,
		unknown
	>[]) {
		const uri = str(item.uri);
		const label = str(item.label);
		if (!uri || !label) continue;
		const path = pageHref(entries, home, '', uri);
		if (!path) continue;
		navigation.push({ label, href: link(path), external: false, current: path === here });
	}
	const covers: NonNullable<AtmoView['covers']> = {};
	for (const section of sections) {
		if (section.type !== 'flow' || section.sectionKind !== 'split') continue;
		const uri = str(section.options?.projectPage);
		const path = uri && pageHref(entries, home, '', uri);
		if (!uri || !path) continue;
		const href = link(path);
		const title =
			navigation.find((item) => item.href === href)?.label ??
			str(entries.find((entry) => entry.uri === uri)?.value.title) ??
			href;
		for (const child of section.children)
			if (child.type === 'leaf' && !child.splitSide && photoLeaf(child))
				covers[child.id] = { href, title };
	}

	const name = str(site.name) ?? '';
	const title = str(page.title);
	const data = {
		page: 'blento.self',
		did: doc.did,
		handle: doc.did,
		cards: [],
		sections: [],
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
		view: {
			did: doc.did,
			handle: doc.did,
			migrated: true,
			base: '',
			title: title ? `${title} · ${name}` : name,
			description: str(site.description) ?? '',
			theme: siteTheme(site.theme, page.theme),
			navigation,
			...(header && { header }),
			...(Object.keys(covers).length && { covers }),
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
