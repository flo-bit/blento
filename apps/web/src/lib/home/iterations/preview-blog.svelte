<script lang="ts">
	import type { Snippet } from 'svelte';
	import { afterNavigate } from '$app/navigation';
	import Document from '#lib/atmo/view/Document.svelte';
	import { page } from '$app/state';
	import type { ThemeView } from '#lib/page/types.ts';
	import { documentOf, findPost, postHref } from './preview-blog.ts';

	// A post opens in place of the list, which stays as it was left. The address has the post, so
	// it can be reloaded and the browser's own Back works.
	let {
		children,
		theme
	}: {
		children: Snippet;
		/** In the editor, whose page element has the theme: the post needs one of its own. */
		theme?: ThemeView;
	} = $props();

	const post = $derived(findPost(page.url.searchParams.get('post')));
	const back = $derived(postHref(page.url));
	let root: HTMLDivElement;
	let fromList = false;

	afterNavigate(({ from, to }) => {
		if (!from || from.url.pathname !== to?.url.pathname) return;
		const before = from.url.searchParams.get('post');
		const now = to.url.searchParams.get('post');
		if (before === now) return;
		fromList = !before;
		if (before && !now)
			root
				.querySelector<HTMLElement>(`article a[href$="post=${CSS.escape(before)}"]`)
				?.focus({ preventScroll: true });
	});

	/** The way back, when the list is where this came from: to the same place in it. */
	function click(event: MouseEvent) {
		if (!post || !fromList || event.button || event.metaKey || event.ctrlKey) return;
		if (event.shiftKey || event.altKey || !(event.target instanceof Element)) return;
		if (event.target.closest('a')?.getAttribute('href') !== back) return;
		event.preventDefault();
		history.back();
	}
</script>

<div bind:this={root} onclickcapture={click}>
	<div hidden={!!post}>{@render children()}</div>
	{#if post}
		<div
			{...theme?.attributes}
			data-atmo-site={theme && 'editor'}
			class={theme && ['@container/wrapper min-h-dvh pb-20', theme.scheme]}
			style:color-scheme={theme?.scheme}
		>
			<!-- The published item page: one narrow document. -->
			<div class="mx-auto w-full max-w-xl px-4 pt-6 pb-8 lg:px-10" data-post={post.slug}>
				<Document document={documentOf(post, back)} />
			</div>
		</div>
	{/if}
</div>
