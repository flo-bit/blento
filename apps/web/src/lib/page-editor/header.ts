import type { PageNode } from '@atmo-dev/kit/page';
import * as TID from '@atcute/tid';
import {
	addPage,
	everyId,
	profileNode,
	slugify,
	toggleNavigation,
	uniquePath,
	type AnyNode,
	type DraftPage
} from '@atmo-dev/kit/page-editor/core';
import { readHeader, type HeaderLook } from '#lib/page/header.ts';
import type { EditorState } from './editor.svelte.ts';

type Data = Record<string, unknown>;
const obj = (value: unknown): Data =>
	value && typeof value === 'object' && !Array.isArray(value) ? (value as Data) : {};

/** A compact or hidden header never discards the profile, its image frame or its tasks. */
function writeHeader(page: DraftPage, look?: HeaderLook) {
	const theme = { ...obj(page.value.theme) };
	const header = { ...obj(theme.header) };
	if (look) header.layout = look.layout;
	else delete header.layout;
	if (look?.fade) header.fade = true;
	else delete header.fade;
	if (Object.keys(header).length) theme.header = header;
	else delete theme.header;
	if (Object.keys(theme).length) page.value.theme = theme;
	else delete page.value.theme;
	if (!look || look.layout === 'none' || look.layout === 'floating') return;
	const sections = (page.value.sections ??= []) as AnyNode[];
	const profile = sections.find((node) => obj(node.content).$type === 'page.atmo.content#profile');
	const position = look.layout === 'rail' ? 'side' : 'top';
	if (profile) {
		profile.presentation = {
			...obj(profile.presentation),
			$type: 'page.atmo.presentation#profile',
			position
		};
	} else {
		const node = profileNode(position);
		const ids = everyId(sections as PageNode[]);
		for (let n = 2; ids.has(node.id); n++) node.id = `profile-${n}`;
		sections.unshift(node);
	}
}

export function setHeader(ed: EditorState, look?: HeaderLook, all = false) {
	return ed.edit((draft) => {
		for (const page of draft.pages) {
			if (page.rkey === ed.open || (all && ed.pages.some((entry) => entry.rkey === page.rkey)))
				writeHeader(page, look);
		}
	});
}

/** Use the current design for new pages, not its text, images or unrelated page settings. */
export function addMenuPage(ed: EditorState, title: string) {
	const name = title.trim() || 'New page';
	const look = readHeader(ed.page.value.theme);
	const key = TID.now();
	const ok = ed.edit((draft) => {
		const path = uniquePath(draft, slugify(name) || '/page');
		// Kit adds Home automatically with the first menu. On an existing multi-page
		// site an empty menu is deliberate, not an invitation to re-list hidden pages.
		const first = ed.pages.length === 1;
		const page = addPage(draft, { title: name, path, navigation: first }, key);
		if (!first) toggleNavigation(draft, page, true);
		if (look && look.layout !== 'none') writeHeader(page, look);
	});
	if (ok) ed.openPage(key);
	return ok ? key : undefined;
}
