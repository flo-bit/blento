import { appLinkUri, toUri } from '@atmo-dev/kit/page';
import { pageUri } from '@atmo-dev/kit/page-editor/core';
import { buttonAddress } from './button-address.ts';
import type { EditorState } from './editor.svelte.ts';

const PAGE = 'page.atmo.page';

/** Whether `uri` names a page record of this site: a native internal link. */
export const isPageLink = (did: string, uri: unknown): uri is string =>
	typeof uri === 'string' && uri.startsWith(`at://${did}/${PAGE}/`) && !uri.slice(1).includes('?');

const rkeyOf = (uri: string) => uri.slice(uri.lastIndexOf('/') + 1);

/** A page a link can point to, by record so renames and new paths keep it. */
export type PageChoice = { uri: string; rkey: string; title: string };

/** The site's pages as their menu label or title, the open page last-resort excluded. */
export function pageChoices(ed: EditorState, keep?: string): PageChoice[] {
	return ed.pages
		.map((page) => {
			const uri = pageUri(ed.doc, page.rkey);
			const title = ed.menu.find((item) => item.uri === uri)?.label ?? ed.pageTitle(page);
			return { uri, rkey: page.rkey, title };
		})
		.filter((page) => page.rkey !== ed.open || page.uri === keep);
}

/** The page a link points to, while that page exists. */
export function linkedPage(ed: EditorState, uri: unknown): PageChoice | undefined {
	if (!isPageLink(ed.did, uri)) return;
	return pageChoices(ed, uri).find((page) => page.uri === uri);
}

/** What a link shows in the editor: the page's title, else the address as stored. */
export function destinationLabel(ed: EditorState, uri: unknown) {
	const page = linkedPage(ed, uri);
	if (page) return page.title;
	if (isPageLink(ed.did, uri)) return 'Missing page';
	return typeof uri === 'string' ? uri : '';
}

/**
 * A destination as stored: a page of this site, or an address. Buttons also take a mailbox or an
 * international number. Undefined when the address is not valid.
 */
export function readDestination(
	ed: EditorState,
	value: string,
	options: { button?: boolean; app?: boolean } = {}
) {
	const text = value.trim();
	if (isPageLink(ed.did, text)) return linkedPage(ed, text) ? text : undefined;
	if (options.button) return buttonAddress(text);
	return toUri(text) ?? (options.app ? appLinkUri(text) : undefined);
}

/**
 * Where an internal link goes on the editor's canvas: the page by record key, as a fragment so it
 * passes the renderer's link check and never leaves the editor. Other hrefs stay as they are.
 */
export function previewHref(did: string, uri: unknown) {
	return isPageLink(did, uri) ? `#page=${encodeURIComponent(rkeyOf(uri))}` : undefined;
}

/** A leaf's internal link, rewritten for the canvas (in place). */
export function canvasLink(
	did: string,
	data: Record<string, unknown>,
	title: (uri: string) => string | undefined
) {
	const href = previewHref(did, data.href);
	if (!href) return;
	data.domain = title(String(data.href));
	data.href = href;
}

/** A click on an internal link in the preview opens that page in the editor instead. */
export function followPreviewLink(ed: EditorState, event: MouseEvent) {
	if (event.defaultPrevented || event.button) return;
	const anchor = (event.target as Element | null)?.closest?.('a[href^="#page="]');
	if (!anchor) return;
	// Never a jump to a missing fragment, in Edit or with a modifier key either.
	event.preventDefault();
	if (!ed.preview) return;
	const rkey = decodeURIComponent(anchor.getAttribute('href')!.slice('#page='.length));
	if (!ed.pages.some((page) => page.rkey === rkey)) return;
	ed.openPage(rkey);
	window.scrollTo({ top: 0, behavior: 'instant' });
}
