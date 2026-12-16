import { untrack } from 'svelte';
import { SvelteURLSearchParams } from 'svelte/reactivity';
import { replaceState } from '$app/navigation';
import { page } from '$app/state';
import { blockOptions } from '#lib/page/blocks.ts';
export { projectTarget } from '#lib/page-editor/cover-links.ts';
import type { EditorState } from '#lib/page-editor/editor.svelte.ts';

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
