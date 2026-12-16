<script lang="ts">
	import { onMount } from 'svelte';
	import { page } from '$app/state';
	import { editorTheme } from '#lib/atmo/theme.ts';
	import { toast } from '#lib/components/ui/toast.ts';
	import PageEditor from '#lib/page-editor/PageEditor.svelte';
	import { guestData, type Trial, type TrialWriter } from '#lib/page-editor/guest.ts';
	import { copyTheme, pointAtEditor } from '#lib/home/iterations/copy-theme.ts';
	import Blog from '#lib/home/iterations/preview-blog.svelte';
	import { feedViews, watchFeedPreview } from '#lib/home/iterations/preview-feed.ts';
	import blogRules from '#lib/home/iterations/preview-blog.css?raw';
	import { blogViews, postHref } from '#lib/home/iterations/preview-blog.ts';
	import { copyWriter, openCopy, type About } from '#lib/home/iterations/edit-store.ts';
	import { readLayout } from '#lib/home/iterations/SwitcherLayouts.ts';
	import { projectNavigation } from '#lib/home/iterations/edit-projects.svelte.ts';
	import { copyMotion } from '#lib/home/iterations/preview-motion.ts';
	import { copyPlayer } from '#lib/home/iterations/preview-player.ts';

	type Opened = Trial & About & { writer: TrialWriter };
	let copy = $state.raw<Opened>();
	let problem = $state('');
	let reading = $state(false);
	// The draft as last written: local entries go with the list they stand in for.
	let doc = $state.raw<Trial['doc']>();
	onMount(async () => {
		const id = page.params.copy!;
		try {
			const saved = await openCopy(id);
			if (!saved) {
				problem = 'This copy isn’t in this browser.';
				return;
			}
			const writer = copyWriter(id, saved, () =>
				toast.info('This copy is only for trying out the homepage. It can’t be published.')
			);
			doc = saved.doc;
			copy = {
				...saved,
				writer: {
					...writer,
					write(next, siteFiles) {
						doc = next;
						return writer.write(next, siteFiles);
					}
				}
			};
		} catch (cause) {
			// Never a blank page in its place: that could be saved over what is still there.
			console.warn('Homepage copy:', cause);
			problem = 'This copy couldn’t be opened. It was left as it is.';
		}
	});
	const blogTheme = $derived.by(() => {
		if (!doc) return;
		const site = doc.site.value.theme;
		const home = doc.pages[0].value.theme;
		return copyTheme(editorTheme(site, home), 'blog', site, home);
	});
</script>

<svelte:head><meta name="robots" content="noindex" /></svelte:head>
{#if copy}
	{@const layout = readLayout(new URLSearchParams(copy.from).get('layout'))}
	{#snippet editor(open: Opened, views: Parameters<typeof PageEditor>[1]['v3']['views'])}
		<div
			class="copy"
			{@attach copyMotion}
			{@attach layout === 'music' ? copyPlayer : undefined}
			{@attach (root) => {
				if (layout === 'feed') return watchFeedPreview(root, (value) => (reading = value));
			}}
		>
			<PageEditor
				data={guestData}
				contentFirst
				dress={(view, site, page) => {
					const theme = copyTheme(view, layout, site, page);
					return layout === 'blog'
						? { ...theme, css: `${theme.css}\n${pointAtEditor(blogRules)}` }
						: theme;
				}}
				v3={{
					doc: open.doc,
					views,
					write: false,
					base: '',
					guest: {
						failed: false,
						siteFiles: open.siteFiles,
						writer: open.writer,
						setupNavigation:
							layout === 'carousel' && open.doc.pages.length > 1
								? (ed) => projectNavigation(ed, open.from)
								: undefined
					}
				}}
			/>
		</div>
	{/snippet}
	{#if layout === 'blog'}
		<Blog theme={blogTheme}>
			{@render editor(
				copy,
				blogViews(
					() => doc!,
					(slug) => postHref(page.url, slug)
				)
			)}
		</Blog>
	{:else}
		{@render editor(
			copy,
			layout === 'feed'
				? feedViews(
						() => doc!,
						() => reading
					)
				: {}
		)}
	{/if}
	<nav
		aria-label="Homepage preview"
		class="border-base-300 dark:border-base-700 dark:bg-base-900 fixed bottom-[max(1rem,env(safe-area-inset-bottom))] left-4 z-20 flex gap-3 rounded-full border bg-white px-3 py-1.5 text-xs"
	>
		<a href="/home-preview{copy.from}" data-sveltekit-reload>Back to preview</a>
		<a href="/home-preview/edit" data-sveltekit-reload>All copies</a>
	</nav>
{:else if problem}
	<div class="grid justify-center gap-3 p-12 text-center text-sm">
		<p role="alert">{problem}</p>
		<a class="underline" href="/home-preview/edit">All copies</a>
	</div>
{:else}
	<p role="status" class="p-12 text-center text-sm">Opening your copy…</p>
{/if}

<style>
	/* A demo copy has nowhere to go. The button stays mounted: it is what saves the draft. */
	.copy :global([data-guest-draft]) {
		display: none;
	}
</style>
