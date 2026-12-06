<script lang="ts">
	import { Button, Icon } from '@atmo-dev/kit';
	import Plus from '@sketchyicons/svelte/icons/plus';
	import { CardDefinitionsByType } from '#lib/cards/index.ts';
	import type { CardDefinition } from '#lib/cards/types.ts';
	import CardPreview from '#lib/components/card-command/CardPreview.svelte';
	import { previewFor } from '#lib/components/card-command/catalog.ts';

	// What a page without any card shows in the editor: the quickest ways to a first card.
	let {
		onadd,
		onmore,
		onstarter
	}: {
		onadd: (cardDef: CardDefinition) => void;
		/** Open the full list of cards. */
		onmore: () => void;
		/** Add a few cards from the person's Bluesky profile. */
		onstarter: () => void;
	} = $props();

	const suggestions = ['link', 'image', 'text', 'bigsocial', 'latestPost']
		.map((type) => CardDefinitionsByType[type])
		.filter(Boolean);

	const tile =
		'hover:bg-base-200/70 dark:hover:bg-base-800/70 focus-visible:outline-accent-700 dark:focus-visible:outline-accent-300 flex min-w-0 cursor-pointer flex-col gap-1.5 rounded-[18px] p-1.5 text-left transition-colors duration-(--atmo-duration) focus-visible:outline-2';
</script>

<div class="pointer-events-auto relative mx-auto flex max-w-md flex-col px-2 py-6">
	<h2 class="text-base-950 dark:text-base-50 text-lg font-medium tracking-tight">
		Add your first card
	</h2>
	<p class="text-base-600 dark:text-base-400 mt-1 text-sm">
		Pick one<span class="pointer-coarse:hidden">, or paste a link anywhere on this page</span>.
	</p>

	<div class="-mx-1.5 mt-4 grid grid-cols-3 gap-1">
		{#each suggestions as cardDef (cardDef.type)}
			<button type="button" class={tile} onclick={() => onadd(cardDef)}>
				<CardPreview preview={previewFor(cardDef.type)} icon={cardDef.icon} />
				<span
					class="text-base-950 dark:text-base-50 line-clamp-2 px-1 pb-0.5 text-xs leading-snug font-medium sm:text-[.8125rem]"
				>
					{cardDef.name}
				</span>
			</button>
		{/each}
		<button type="button" class={tile} onclick={onmore}>
			<span
				class="border-base-300 dark:border-base-700 text-base-600 dark:text-base-400 flex aspect-4/3 w-full items-center justify-center rounded-[14px] border border-dashed"
			>
				<Icon img={Plus} size={22} />
			</span>
			<span
				class="text-base-950 dark:text-base-50 px-1 pb-0.5 text-xs leading-snug font-medium sm:text-[.8125rem]"
			>
				All cards
			</span>
		</button>
	</div>

	<Button variant="secondary" class="mt-4 self-start" onclick={onstarter}>
		Start with my Bluesky profile
	</Button>
</div>
