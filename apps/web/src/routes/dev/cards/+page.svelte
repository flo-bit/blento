<script lang="ts">
	import { page } from '$app/state';
	import { goto } from '$app/navigation';
	import { Select, ToggleGroup, ToggleGroupItem } from '@atmo-dev/kit';
	import Showcase from '#lib/dev/showcase/Showcase.svelte';
	import {
		CARDS,
		DESIGNS,
		readState,
		queryOf,
		SIZES,
		type State
	} from '#lib/dev/showcase/state.ts';
	import { presets } from '@atmo-dev/kit/page-theme';

	const state = $derived(readState(page.url.searchParams));
	const set = (change: Partial<State>) =>
		goto(queryOf({ ...state, ...change }) || '?', { replace: true, reset: false });
</script>

<svelte:head><title>Cards</title></svelte:head>

{#if state.frame}
	<Showcase {state} />
{:else}
	<div class="flex h-dvh flex-col">
		<div
			class="border-base-200 dark:border-base-800 flex flex-wrap items-center gap-3 border-b p-2 text-sm"
		>
			<Select
				aria-label="Card"
				value={state.card}
				onchange={(e) => set({ card: e.currentTarget.value })}
			>
				<option value="all">All cards</option>
				{#each CARDS as card (card)}<option value={card}>{card}</option>{/each}
			</Select>
			<ToggleGroup
				aria-label="Size"
				size="sm"
				value={state.size}
				onValueChange={(v) => v && set({ size: v as State['size'] })}
			>
				{#each SIZES as size (size)}<ToggleGroupItem value={size}>{size}</ToggleGroupItem>{/each}
			</ToggleGroup>
			<ToggleGroup
				aria-label="Viewport"
				size="sm"
				value={state.view}
				onValueChange={(v) => v && set({ view: v as State['view'] })}
			>
				<ToggleGroupItem value="desktop">Desktop</ToggleGroupItem>
				<ToggleGroupItem value="mobile">Mobile</ToggleGroupItem>
			</ToggleGroup>
			<ToggleGroup
				aria-label="Theme"
				size="sm"
				value={state.theme}
				onValueChange={(v) => v && set({ theme: v as State['theme'] })}
			>
				<ToggleGroupItem value="light">Light</ToggleGroupItem>
				<ToggleGroupItem value="dark">Dark</ToggleGroupItem>
				<ToggleGroupItem value="accent">Accent</ToggleGroupItem>
			</ToggleGroup>
			<Select
				aria-label="Design"
				value={state.design}
				onchange={(e) => set({ design: e.currentTarget.value as State['design'] })}
			>
				{#each DESIGNS as id (id)}<option value={id}>{presets[id].name}</option>{/each}
			</Select>
		</div>
		<div class="bg-base-100 dark:bg-base-950 flex min-h-0 flex-1 justify-center overflow-auto">
			<iframe
				title="Cards"
				class="h-full shrink-0 bg-white"
				style:width="{state.view === 'mobile' ? 390 : 1280}px"
				src="?{new URLSearchParams({
					...Object.fromEntries(new URLSearchParams(queryOf(state).slice(1))),
					frame: '1'
				})}"
			></iframe>
		</div>
	</div>
{/if}
