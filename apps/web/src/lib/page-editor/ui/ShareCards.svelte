<script lang="ts">
	import { untrack, type Snippet } from 'svelte';
	import type { EditorState } from '../editor.svelte.ts';
	import { previewShareCards } from '#lib/og/preview.remote.ts';
	import { isLayout, type Layout } from '#lib/og/card.ts';

	// Settings > Sharing: the link preview as it will look, and the other layouts to pick from.
	let { ed, fallback }: { ed: EditorState; fallback?: Snippet } = $props();

	const NAMES: Record<Layout, string> = {
		profile: 'Profile',
		bento: 'Bento',
		gallery: 'Gallery',
		cover: 'Cover',
		editorial: 'Editorial',
		links: 'Links'
	};
	type Preview = { auto: Layout; images: { layout: Layout; src: string }[] };
	let preview = $state<Preview>();
	let failed = $state(false);
	const stored = $derived(
		(ed.doc.site.value.theme as { shareCard?: unknown } | undefined)?.shareCard
	);
	const choice = $derived(isLayout(stored) ? stored : 'auto');
	const shown = $derived(
		preview?.images.find((i) => i.layout === (choice === 'auto' ? preview?.auto : choice)) ??
			preview?.images.find((i) => i.layout === preview?.auto)
	);

	// Drawn from the open page's records when the tab opens or the page changes; not on every
	// edit, and not when a layout is picked (all of them are drawn at once).
	$effect(() => {
		// The publish link always points home, even when opened from a subpage.
		if (fallback) void ed.doc.site.cid;
		else void ed.open;
		let stale = false;
		// Untracked: a command updates reactive state of its own while it runs.
		untrack(() => {
			preview = undefined;
			failed = false;
			const site = $state.snapshot(ed.doc.site.value) as Record<string, unknown>;
			const page = $state.snapshot((fallback && ed.home ? ed.home : ed.page).value) as Record<
				string,
				unknown
			>;
			previewShareCards({ site, page }).then(
				(result) => {
					if (!stale) preview = result as Preview;
				},
				() => {
					if (!stale) failed = true;
				}
			);
		});
		return () => (stale = true);
	});
</script>

<div class="grid gap-3">
	<div
		class="bg-base-100 dark:bg-base-800 aspect-[1.91] w-full overflow-hidden {fallback
			? ''
			: 'rounded-xl'}"
		aria-live="polite"
	>
		{#if shown}
			<img class="size-full object-cover" src={shown.src} alt="Link preview" />
		{:else if fallback}
			{@render fallback()}
		{:else}
			<div class="text-base-600 dark:text-base-400 grid size-full place-items-center text-xs">
				{failed ? 'Preview unavailable' : 'Drawing preview…'}
			</div>
		{/if}
	</div>
	{#if preview && !fallback}
		<div
			class="grid grid-cols-3 gap-2 sm:grid-cols-4"
			role="radiogroup"
			aria-label="Link preview layout"
		>
			{#each [{ layout: 'auto' as const, src: preview.images.find((i) => i.layout === preview?.auto)?.src }, ...preview.images] as option (option.layout)}
				<button
					type="button"
					role="radio"
					aria-checked={choice === option.layout}
					class={[
						'grid gap-1 rounded-lg p-1 text-left text-xs outline-offset-2',
						choice === option.layout
							? 'bg-accent-100 text-accent-900 dark:bg-accent-950 dark:text-accent-100'
							: 'hover:bg-base-100 dark:hover:bg-base-800'
					]}
					onclick={() => ed.setShareCard(option.layout === 'auto' ? undefined : option.layout)}
				>
					{#if option.src}<img
							class="aspect-[1.91] w-full rounded-md object-cover"
							src={option.src}
							alt=""
						/>{/if}
					<span class="px-0.5 font-medium">
						{option.layout === 'auto' ? `Auto · ${NAMES[preview.auto]}` : NAMES[option.layout]}
					</span>
				</button>
			{/each}
		</div>
	{/if}
</div>
