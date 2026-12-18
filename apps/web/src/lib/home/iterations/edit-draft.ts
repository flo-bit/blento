/** A homepage layout as an ordinary guest draft: the same nodes, with its photos as uploads. */
import { pageIssues, siteIssues, type PageNode } from '@atmo-dev/kit/page';
import * as TID from '@atcute/tid';
import {
	addPage,
	openPostsHere,
	pageProblems,
	locate,
	pageUri,
	postLists,
	profileNode,
	setTitle,
	toggleNavigation,
	toDraft,
	type DraftDoc,
	type PageDocument,
	type PageTask
} from '@atmo-dev/kit/page-editor/core';
import { patchBlock } from '#lib/page/blocks.ts';
import { newGuest } from '#lib/page-editor/guest.ts';
import { inheritHeader, setProfileStyle } from '#lib/page-editor/header.ts';
import { SiteIcons } from '#lib/page-editor/site-icons.ts';
import { isSimpleLayout } from '#lib/page-editor/recipes.ts';
import type { Choice } from '#lib/page-editor/design/catalog.ts';
import { canvasSections } from './CanvasDeck.ts';
import { avatar, siteOf, todo } from './preview-content.ts';
import { isPreviewLayout, previewSections } from './preview-layouts.ts';
import { media } from './preview-media.ts';
import { projectPages } from './preview-projects.ts';
import { simpleSections } from './preview-simple.ts';
import { storedTheme } from './preview-theme.ts';
import type { LayoutId } from './SwitcherLayouts.ts';

/** The layout's stored sections. None yet for one that only draws itself: it cannot be edited. */
export function editSections(layout: LayoutId, origin: string): PageNode[] | undefined {
	if (layout === 'blank') return [];
	const id: string = layout;
	if (id === 'canvas') return canvasSections(origin);
	if (isPreviewLayout(id)) return previewSections(id, origin);
	if (isSimpleLayout(id)) return simpleSections(id, origin);
}

/** `siteFiles`: the profile picture's bytes, kept as the guest editor keeps an uploaded one. */
export type Copy = { doc: PageDocument; images: Map<string, Blob>; siteFiles?: ArrayBuffer[] };
type Content = { $type?: string; alt?: string; image?: { ref?: { $link?: string } } };

async function loadPhoto(url: string) {
	const response = await fetch(url);
	const blob = await response.blob();
	if (!response.ok || !blob.size || !blob.type.startsWith('image/'))
		throw new Error(`Photo missing: ${url}`);
	return blob;
}

/**
 * The layout's records, synchronously: what the homepage draws. Photos are pending uploads that
 * still point at their files on this site; `copyLayout` swaps those for the files themselves.
 * Throws rather than return records the editor could not save.
 */
export function layoutDocument(layout: LayoutId, choice: Choice, origin: string): PageDocument {
	const source = editSections(layout, origin);
	if (!source) throw new Error(`${layout} has no editable sections`);
	// The preview shares its card objects between layouts. A draft owns all of its own.
	const sections: PageNode[] = JSON.parse(JSON.stringify(source));
	const doc = newGuest();
	const page = doc.pages[0];
	const tasks: PageTask[] = [];

	function adopt(node: PageNode, key: string, ids: Set<string>) {
		if (ids.has(node.id)) throw new Error(`Two nodes are called ${node.id}`);
		ids.add(node.id);
		for (const child of (node.children ?? []) as PageNode[]) adopt(child, key, ids);
		const content = node.content as Content | undefined;
		const link = content?.image?.ref?.$link;
		if (!link) return;
		const at = { page: key, node: node.id, field: 'content.image' };
		const drawing = todo.find((task) => task.kind === 'uploadDrawing' && task.cid === link);
		if (drawing?.kind === 'uploadDrawing') {
			tasks.push({ kind: 'uploadDrawing', ...at, cid: link, svg: drawing.svg });
			return;
		}
		if (content.$type !== 'page.atmo.content#image' || !Object.hasOwn(media, link))
			throw new Error(`No file for ${node.id}`);
		const url = origin + media[link].src;
		// What the editor stores for a picked file: a link to itself until the upload runs.
		node.content = { $type: 'page.atmo.content#link', uri: url as `https:${string}` };
		node.presentation = { $type: 'page.atmo.presentation#image' };
		tasks.push({ kind: 'uploadImage', ...at, url, alt: content.alt ?? '' });
	}

	const draft = toDraft(doc);
	dress(draft, layout, choice);
	if (layout === 'carousel') {
		const home = draft.pages[0];
		setTitle(home, 'Projects');
		toggleNavigation(draft, home, true);
		inheritHeader(draft, home);
		for (const project of projectPages) {
			const { slug, title, cover } = project;
			const study = addPage(draft, { kind: 'sections', path: `/${slug}`, title }, TID.now());
			inheritHeader(draft, study);
			study.value.sections = JSON.parse(JSON.stringify(project.sections()));
			// Replacing a Split photo creates a new child. Keep its destination on the Split.
			const index = sections.findIndex((section) =>
				section.children?.some((child) => child.id === cover)
			);
			if (index < 0) throw new Error(`Missing project cover: ${cover}`);
			sections[index] = patchBlock(sections[index], { projectPage: pageUri(doc, study.rkey) });
		}
	}
	const home = draft.pages[0].value;
	home.sections = [...(home.sections as PageNode[]), ...sections] as typeof home.sections;
	for (const { rkey, value } of draft.pages) {
		const ids = new Set<string>();
		for (const section of value.sections as PageNode[]) adopt(section, rkey, ids);
	}
	// Posts open on a page of the copy, made the way the editor makes it.
	if (layout === 'blog')
		for (const list of postLists(draft.pages[0]))
			openPostsHere(draft, draft.pages[0], list, TID.now());
	const made: PageDocument = {
		...doc,
		site: { cid: null, value: draft.site.value as typeof doc.site.value },
		pages: draft.pages.map(({ rkey, value }, i) =>
			i
				? { rkey, key: rkey, cid: null, value: value as typeof page.value }
				: { ...page, value: home as typeof page.value }
		),
		tasks
	};
	const problems = issues(made);
	if (problems.length) throw new Error(problems.join('\n'));
	return made;
}

/** The profile picture a layout starts with, if any. */
export const layoutAvatar = (layout: LayoutId) => (layout === 'grid' ? avatar : undefined);

/**
 * The layout's records with their files, as the guest editor keeps a picked one: each photo a
 * blob behind a `blob:` URL of its own. Throws rather than return a copy that lacks a photo.
 */
export async function copyLayout(
	layout: LayoutId,
	choice: Choice,
	origin: string,
	load = loadPhoto
): Promise<Copy> {
	const doc = layoutDocument(layout, choice, origin);
	const photos = new Map<string, { url: string; blob: Blob }>();
	try {
		for (const task of doc.tasks) {
			if (task.kind !== 'uploadImage') continue;
			let photo = photos.get(task.url);
			if (!photo) {
				const blob = await load(task.url);
				photo = { url: URL.createObjectURL(blob), blob };
				photos.set(task.url, photo);
			}
			const content = locate(doc, task.page, task.node)?.node.content as { uri?: string };
			if (content?.uri === task.url) content.uri = photo.url;
			task.url = photo.url;
		}
		const icons = new SiteIcons();
		const picture = layoutAvatar(layout);
		if (picture) doc.site.value.icon = { image: await icons.add(await load(origin + picture)) };
		const problems = issues(doc);
		if (problems.length) throw new Error(problems.join('\n'));
		return {
			doc,
			images: new Map([...photos.values()].map((p) => [p.url, p.blob])),
			siteFiles: icons.bytes(doc.site.value)
		};
	} finally {
		// The stored copy keeps the files. Opening it gives each a URL of its own.
		for (const { url } of photos.values()) URL.revokeObjectURL(url);
	}
}

/** Name, text, theme and the profile's place, as Preview.svelte shows them. */
function dress(draft: DraftDoc, layout: LayoutId, choice: Choice) {
	const page = draft.pages[0];
	const centered = layout === 'links' || layout === 'gallery';
	const { name, description } = siteOf(layout);
	if (layout !== 'blank') {
		draft.site.value.name = name;
		draft.site.value.description = description;
	}
	draft.site.value.theme = {
		...storedTheme(choice, choice.scheme),
		...(layout === 'carousel' && { menuHeader: { layout: 'bar', separate: true } })
	};
	page.value.preset = layout === 'grid' ? 'bento' : layout === 'links' ? 'links' : 'sections';
	const profile = layout === 'grid' || layout === 'blank' ? 'side' : centered ? 'top' : undefined;
	page.value.sections = (profile ? [profileNode(profile)] : []) as typeof page.value.sections;
	if (centered) setProfileStyle(page, 'center');
}

/** Kit's checks before a save. They know files only once uploaded, so a local one passes as a link. */
export function issues(doc: PageDocument): string[] {
	const local = new Set(doc.tasks.flatMap((t) => (t.kind === 'uploadImage' ? [t.url] : [])));
	return [
		...siteIssues(doc.site.value, doc.did).map(({ message }) => message),
		...doc.pages.flatMap(({ value }) =>
			pageIssues(
				JSON.parse(JSON.stringify(value), (key, entry) =>
					key === 'uri' && local.has(entry) ? 'https://atmo.page/' : entry
				),
				doc.did
			).map(({ message }) => message)
		),
		...pageProblems(doc)
	];
}
