<script module lang="ts">
	// The server allows one draw per owner. A quick Settings → Publish must not
	// race the still-running settings render or reuse its stale result.
	const drawing = new WeakMap<EditorState, Promise<unknown>>();
</script>

<script lang="ts">
	import { untrack, type Snippet } from 'svelte';
	import type { EditorState } from '../editor.svelte.ts';
	import { previewShareCards } from '#lib/og/preview.remote.ts';
	import { reviewPage } from '../preview-images.ts';
	import { isLayout, type RenderLayout } from '#lib/og/card.ts';

	// Settings > Sharing: the link preview as it will look, and the other layouts to pick from.
	let { ed, fallback }: { ed: EditorState; fallback?: Snippet } = $props();

	const NAMES: Record<RenderLayout, string> = {
		profile: 'Profile',
		bento: 'Bento',
		gallery: 'Gallery',
		cover: 'Cover',
		editorial: 'Editorial',
		links: 'Links',
		split: 'Split'
	};
	type Preview = {
		auto: RenderLayout;
		images: { layout: RenderLayout; src: string; pendingPhotos?: boolean }[];
	};
	let preview = $state<Preview>();
	let failed = $state(false);
	const stored = $derived(
		(ed.doc.site.value.theme as { shareCard?: unknown } | undefined)?.shareCard
	);
	const choice = $derived(isLayout(stored) ? stored : 'auto');
	const auto = $derived(preview?.images.find((i) => i.layout === preview?.auto));
	const shown = $derived(preview?.images.find((i) => i.layout === choice) ?? auto);
	const options = $derived([
		{ layout: 'auto' as const, src: auto?.src },
		...(preview?.images.flatMap(({ layout, src }) => (isLayout(layout) ? [{ layout, src }] : [])) ??
			[])
	]);

	// The publish link always points home, even when opened from a subpage.
	// Track the page key, not every new editor snapshot while the command is in flight.
	const target = $derived(fallback ? ed.home?.rkey : ed.open);
	$effect(() => {
		void target;
		let stale = false;
		// Untracked: a command updates reactive state of its own while it runs.
		untrack(() => {
			preview = undefined;
			failed = false;
			const previous = drawing.get(ed);
			const draw = async () => {
				try {
					await previous;
					if (stale) return;
					const did = ed.did;
					const site = $state.snapshot(ed.doc.site.value) as Record<string, unknown>;
					const page = await reviewPage(
						ed.doc,
						fallback && ed.home ? ed.home : ed.page,
						!!fallback
					);
					if (stale) return;
					const result = await previewShareCards({ did, site, page, single: !!fallback });
					if (!stale) preview = result as Preview;
				} catch {
					if (!stale) failed = true;
				}
			};
			// Bound the entire wait, including a previous Settings draw. A timeout
			// releases the queue and fences off both late requests and responses.
			const bounded = new Promise<void>((resolve) => {
				const timer = setTimeout(() => {
					if (!stale) failed = true;
					stale = true;
					resolve();
				}, 12_000);
				void draw().finally(() => {
					clearTimeout(timer);
					resolve();
				});
			});
			drawing.set(ed, bounded);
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
		{:else if fallback && failed}
			{@render fallback()}
		{:else}
			<div class="text-base-600 dark:text-base-400 grid size-full place-items-center text-xs">
				{failed ? 'Preview unavailable' : 'Drawing preview…'}
			</div>
		{/if}
	</div>
	{#if fallback && shown?.pendingPhotos}
		<p class="text-base-600 dark:text-base-400 px-3 text-xs" role="status">
			New photos will appear after publishing.
		</p>
	{/if}
	{#if preview && !fallback}
		<div
			class="grid grid-cols-3 gap-2 sm:grid-cols-4"
			role="radiogroup"
			aria-label="Link preview layout"
		>
			{#each options as option (option.layout)}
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
