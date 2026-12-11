<script lang="ts">
	/**
	 * Asked once, on a site with nothing stored yet: what the first page is. A page's kind is not
	 * changed afterwards.
	 */
	import { onMount } from 'svelte';
	import { Icon } from '@atmo-dev/kit';
	import Files from '@sketchyicons/svelte/icons/files';
	import LayoutGrid from '@sketchyicons/svelte/icons/layout-grid';
	import Link from '@sketchyicons/svelte/icons/link';
	import Newspaper from '@sketchyicons/svelte/icons/newspaper';
	import Rows from '@sketchyicons/svelte/icons/rows-3';
	import { FIRST_KINDS, type FirstKind } from '@atmo-dev/kit/page-editor/core';

	let { onpick }: { onpick: (kind: FirstKind) => void } = $props();

	// Set once the choices react to a click (browser tests wait for it).
	let ready = $state(false);
	onMount(() => (ready = true));

	const ICONS = {
		bento: LayoutGrid,
		links: Link,
		sections: Rows,
		posts: Newspaper,
		multipage: Files
	} as const;
</script>

<div
	class="bg-base-50 dark:bg-base-950 fixed inset-0 z-50 flex items-center justify-center overflow-y-auto px-4 pt-20 pb-10"
	data-atmo-first-page
	data-ready={ready || undefined}
>
	<div class="w-full max-w-xl">
		<h1
			class="font-hand text-base-950 dark:text-base-50 mb-6 text-center text-2xl font-bold sm:text-3xl"
		>
			What should your page be?
		</h1>
		<div class="grid grid-cols-2 gap-2 sm:grid-cols-3">
			{#each FIRST_KINDS as kind, index (kind.id)}
				<button
					type="button"
					class={[
						'border-base-200 dark:border-base-800 hover:border-accent-500 dark:hover:border-accent-400 focus-visible:outline-accent-500 bg-base-100/60 dark:bg-base-900/60 flex cursor-pointer flex-col items-start gap-3 rounded-2xl border p-4 text-left transition-colors focus-visible:outline-2 focus-visible:outline-offset-2',
						index === FIRST_KINDS.length - 1 && 'col-span-2 sm:col-span-1'
					]}
					onclick={() => onpick(kind.id)}
				>
					<span class="text-accent-600 dark:text-accent-400">
						<Icon img={ICONS[kind.id]} size={22} />
					</span>
					<span>
						<span class="text-base-950 dark:text-base-50 block text-sm font-semibold">
							{kind.label}
						</span>
						<span class="text-base-600 dark:text-base-400 block text-xs">{kind.description}</span>
					</span>
				</button>
			{/each}
		</div>
	</div>
</div>
