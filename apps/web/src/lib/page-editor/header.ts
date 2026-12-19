import * as TID from '@atcute/tid';
import {
	addPage,
	type PageDocument,
	slugify,
	toggleNavigation,
	uniquePath,
	type DraftDoc as Draft,
	type DraftPage,
	type StoredPage
} from '@atmo-dev/kit/page-editor/core';
import { profileStyle, readHeader, type HeaderLook, type ProfileStyle } from '#lib/page/header.ts';
import type { EditorState } from './editor.svelte.ts';
import type { PageNode } from '@atmo-dev/kit/page';

type Data = Record<string, unknown>;
const obj = (value: unknown): Data =>
	value && typeof value === 'object' && !Array.isArray(value) ? (value as Data) : {};

export function customHeader(page: StoredPage | DraftPage) {
	return obj(obj(page.value.theme).header).custom === true;
}

/** Never propagate profile styling, page data or future fields to another page. */
function navigation(look?: HeaderLook): HeaderLook {
	return { layout: look?.layout ?? 'classic', separate: true, ...(look?.fade && { fade: true }) };
}

function writeHeader(
	page: DraftPage,
	look: HeaderLook | undefined,
	custom: boolean,
	style?: ProfileStyle
) {
	const theme = obj(page.value.theme);
	const previous = readHeader(theme);
	const header: Data = { ...obj(theme.header), ...navigation(look) };
	// Keep the last visible choices through saves, undo and independent edits to
	// the other half of the masthead. The renderer ignores these editor hints.
	if (look?.layout !== 'none') {
		delete header.previousLayout;
		delete header.previousDefault;
	} else if (previous?.layout !== 'none') {
		header.previousLayout = previous?.layout ?? 'classic';
		header.previousDefault = !customHeader(page);
	}
	const prior = profileStyle(previous);
	if (style !== 'hidden') delete header.previousProfile;
	else if (prior === 'compact' || prior === 'center') header.previousProfile = prior;
	if (!look?.fade) delete header.fade;
	if (custom) header.custom = true;
	else delete header.custom;
	if (style) header.profile = style;
	else delete header.profile;
	page.value.theme = { ...theme, header };
}

function siteHeader(draft: Draft) {
	return readHeader({ header: obj(draft.site.value.theme).menuHeader });
}

/** Materialize on each addressed page so old readers and stored pages need no
 * cross-page lookup. A local exception survives later site-default edits. */
export function setHeader(ed: EditorState, look?: HeaderLook, all = true) {
	return ed.edit((draft) => {
		if (all) {
			const theme = obj(draft.site.value.theme);
			const menuHeader: Data = { ...obj(theme.menuHeader), ...navigation(look) };
			if (!look?.fade) delete menuHeader.fade;
			draft.site.value.theme = { ...theme, menuHeader };
		}
		for (const page of draft.pages) {
			if (
				page.rkey !== ed.open &&
				(!all || customHeader(page) || !ed.pages.some((entry) => entry.rkey === page.rkey))
			)
				continue;
			writeHeader(page, look, !all, profileStyle(readHeader(page.value.theme)));
		}
	});
}

export function restoreHeader(ed: EditorState) {
	return ed.edit((draft) => {
		const page = draft.pages.find((entry) => entry.rkey === ed.open)!;
		writeHeader(page, siteHeader(draft), false, profileStyle(readHeader(page.value.theme)));
	});
}

export function masthead(ed: EditorState) {
	const look = readHeader(ed.page.value.theme);
	const combined = !!look && !look.separate && look.layout !== 'none' && look.layout !== 'floating';
	return {
		look,
		combined,
		hasHeader: ed.menu.length > 0 && look?.layout !== 'none',
		hasProfile: combined || ed.profileOf(ed.page) !== 'none'
	};
}

/** A layout alone does not render a menu. Explicitly adding one starts with
 * the site's real home page, just like creating a second page does. */
export function showHeader(ed: EditorState) {
	const { look, hasHeader } = masthead(ed);
	if (hasHeader || ed.contentOnly || ed.preview) return;
	return ed.edit((draft) => {
		const page = draft.pages.find((entry) => entry.rkey === ed.open)!;
		if (!ed.menu.length) {
			startMenu(ed, draft);
			const home = draft.pages.find((entry) => entry.rkey === ed.home?.rkey);
			toggleNavigation(draft, home ?? page, true);
		}
		if (look?.layout !== 'none') return;
		const header = obj(obj(page.value.theme).header);
		const previous = readHeader({ header: { ...header, layout: header.previousLayout } });
		const fallback = siteHeader(draft);
		const inherit =
			header.previousDefault === true &&
			fallback?.fade === previous?.fade &&
			(fallback?.layout ?? 'classic') === (previous?.layout ?? 'classic');
		const layout =
			previous?.layout ?? (fallback?.layout === 'none' ? undefined : fallback?.layout) ?? 'classic';
		writeHeader(page, { layout, fade: look.fade }, !inherit, profileStyle(look));
	});
}

export function showProfile(ed: EditorState) {
	if (masthead(ed).hasProfile || ed.contentOnly || ed.preview) return;
	const previous = obj(obj(ed.page.value.theme).header).previousProfile;
	ed.setProfile(
		ed.page,
		obj(ed.profile?.presentation).position === 'side' ? 'side' : 'top',
		previous === 'center' || previous === 'compact' ? previous : undefined
	);
}

export function setProfileStyle(page: DraftPage, style?: ProfileStyle) {
	const look = readHeader(page.value.theme);
	writeHeader(page, look, customHeader(page), style);
}

/** With a first menu there is no previous menu placement to preserve. */
export function startMenu(ed: EditorState, draft: Draft) {
	if (ed.menu.length) return;
	for (const page of draft.pages) {
		if (!ed.pages.some((entry) => entry.rkey === page.rkey)) continue;
		const look = readHeader(page.value.theme);
		if (!look && obj(obj(page.value.theme).header).layout !== undefined) continue;
		// A legacy bar intentionally omits the bio and pronouns. Separating it
		// just to add navigation would make that content visible on the old page.
		if (!look?.separate && look?.layout !== 'none' && look?.layout !== 'bar')
			writeHeader(page, look, false, profileStyle(look));
	}
}

export function inheritHeader(draft: Draft, page: DraftPage) {
	const look = siteHeader(draft);
	if (look) writeHeader(page, look, false);
}

export function addMenuPage(ed: EditorState, title: string, starter?: PageDocument) {
	// Never transplant only the first page of a site with links to its other pages.
	if (
		starter &&
		(starter.pages.length !== 1 ||
			starter.tasks.some((task) => task.page !== starter.pages[0].rkey))
	)
		return;
	const name = title.trim() || 'New page';
	const key = TID.now();
	const ok = ed.edit((draft) => {
		const path = uniquePath(draft, slugify(name) || '/page');
		// On an existing multi-page site an empty menu is deliberate.
		const first = ed.pages.length === 1;
		startMenu(ed, draft);
		const page = addPage(draft, { title: name, path, navigation: first }, key);
		// Copy content and pending media together. The site's profile, navigation and
		// design belong to the existing document, not the sample site.
		const sections = (starter?.pages[0].value.sections ?? []) as PageNode[];
		page.value.sections = structuredClone(
			sections.filter((node) => node.content?.$type !== 'page.atmo.content#profile')
		);
		for (const task of starter?.tasks ?? []) {
			if (task.kind === 'reuploadIcon') throw Error('A page cannot replace the site icon');
			draft.tasks.push({ ...task, page: key });
		}
		if (!first) toggleNavigation(draft, page, true);
		writeHeader(page, siteHeader(draft), false);
	});
	if (ok) ed.openPage(key);
	return ok ? key : undefined;
}
