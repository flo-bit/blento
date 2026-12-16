import { untrack } from 'svelte';
import { SvelteURLSearchParams } from 'svelte/reactivity';
import { replaceState } from '$app/navigation';
import { page } from '$app/state';
import { pageUri } from '@atmo-dev/kit/page-editor/core';
import { blockOptions } from '#lib/page/blocks.ts';
import { setCoverLinks } from '#lib/page-blocks/story/cover-links.ts';
import type { EditorState } from '#lib/page-editor/editor.svelte.ts';

/** A cover points at the record, not its editable address or position in the menu. */
export function projectTarget(ed: EditorState, id: string) {
	const parent = ed.find(id)?.parent;
	if (!parent) return;
	const uri = blockOptions(parent).projectPage;
	if (typeof uri !== 'string') return;
	const target = ed.pages.find(({ rkey }) => pageUri(ed.doc, rkey) === uri);
	if (!target) return;
	const title = ed.menu.find((item) => item.uri === uri)?.label ?? ed.pageTitle(target);
	return { rkey: target.rkey, title };
}

/** Only local Projects copies have a route for each page in their visitor preview. */
export function projectNavigation(ed: EditorState, from: string) {
	if (
		!ed.pages.some(({ value }) =>
			value.sections?.some((section) => blockOptions(section).projectPage)
		)
	)
		return;
	const requested = page.url.searchParams.get('page');
	const slug = new SvelteURLSearchParams(from).get('project');
	const initial = ed.pages.find(({ rkey, value }) =>
		requested ? rkey === requested : slug && value.path === `/${slug}`
	);
	if (initial) ed.openPage(initial.rkey);
	const href = (rkey: string) => `?page=${encodeURIComponent(rkey)}`;
	setCoverLinks((id) => {
		if (!ed.preview) return;
		const target = projectTarget(ed, id);
		if (target) return { ...target, href: href(target.rkey), open: () => ed.openPage(target.rkey) };
	});
	// Follow the native header too. Reloading should reopen the same page, even after a rename.
	// Kit's shallow replaceState changes the browser URL, not page.url.
	let previous = requested;
	$effect(() => {
		const current = ed.open;
		if (current === previous) return;
		previous = current;
		window.scrollTo({ top: 0, behavior: 'instant' });
		untrack(() => replaceState(href(current), page.state));
	});
}
