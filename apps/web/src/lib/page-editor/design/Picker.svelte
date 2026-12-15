<script lang="ts">
	import { Button } from '@atmo-dev/kit';
	import { onMount, tick, type Snippet } from 'svelte';
	import Colors from './Colors.svelte';
	import Samples from './Samples.svelte';
	import { designs, swatch, withDesign, type Choice, type Design } from './catalog.ts';
	let {
		choice = $bindable(),
		current,
		finish
	}: { choice: Choice; current: Choice; finish: (apply: boolean) => void } = $props();
	let colors = $state(false);
	let panel: HTMLDivElement;
	const list = $derived(designs.includes(current.design) ? designs : [current.design, ...designs]);
	function select(design: Design) {
		if (design === current.design && !choice.locked) return current;
		return withDesign(choice, design);
	}
	const items = $derived(
		list.map((design) => ({
			name: design.name,
			design,
			colors: swatch(select(design)),
			current: current.design === design
		}))
	);
	function focus() {
		panel
			.querySelector<HTMLElement>('[data-picker] button[tabindex="0"],.field')
			?.focus({ preventScroll: true });
	}
	onMount(focus);
	async function browse(mode: boolean) {
		colors = mode;
		await tick();
		focus();
	}
</script>

<div
	class="palette atmo zinc light"
	role="dialog"
	aria-modal="true"
	aria-label="Design"
	bind:this={panel}
>
	{#if colors}<Colors bind:choice {dock} />{:else}
		<Samples
			{items}
			initial={list.indexOf(choice.design)}
			onselect={(i) => (choice = select(list[i]))}
		/>
		{@render dock()}
	{/if}
	{#snippet dock(left?: Snippet, right?: Snippet)}
		<div class="dock" class:extended={!!left}>
			<div class="actions">
				<Button variant="ghost" size="sm" onclick={() => finish(false)}>Cancel</Button>
				{@render left?.()}
				<div class="tabs">
					<Button variant="ghost" size="sm" aria-pressed={!colors} onclick={() => browse(false)}>
						Themes
					</Button>
					<Button variant="ghost" size="sm" aria-pressed={colors} onclick={() => browse(true)}>
						Colors
					</Button>
				</div>
				{@render right?.()}
				<Button
					size="sm"
					class="bg-zinc-900 text-white hover:bg-zinc-700"
					onclick={() => finish(true)}
				>
					Done
				</Button>
			</div>
		</div>
	{/snippet}
</div>

<style>
	.palette {
		position: fixed;
		z-index: 45;
		color: #18181b;
		color-scheme: light;
		font:
			500 14px/1.2 system-ui,
			sans-serif;
		background: transparent;
		bottom: max(14px, env(safe-area-inset-bottom));
		left: 50%;
		transform: translateX(-50%);
		display: flex;
		flex-direction: column;
		align-items: center;
		gap: 8px;
		pointer-events: none;
	}
	.dock {
		pointer-events: auto;
		position: relative;
		border: 1px solid #18181b20;
		box-shadow:
			0 9px 36px #09090b35,
			0 1px 5px #09090b12;
		border-radius: 26px;
		padding: 6px;
		background: #fffffff5;
		backdrop-filter: blur(20px);
	}
	.actions,
	.tabs {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 6px;
	}
	.tabs {
		gap: 0;
	}
	.palette :global(button) {
		cursor: pointer;
	}
	.palette :global(.actions button) {
		border-radius: 99px;
	}
	.palette :global(.tabs button[aria-pressed='true']) {
		background: #e8e8ec;
		color: #18181b;
	}
	.extended .actions {
		gap: 2px;
	}
	@media (max-width: 410px) {
		.extended .actions :global(button) {
			padding-inline: 8px;
		}
	}
	@media (max-width: 355px) {
		.extended {
			padding: 4px;
		}
		.extended .actions {
			gap: 0;
		}
		.extended .actions :global(button) {
			padding-inline: 6px;
			font-size: 13px;
		}
	}
	@media (max-width: 375px) {
		.actions :global(button) {
			padding-inline: 7px;
		}
	}
	@media (prefers-reduced-motion: reduce) {
		.palette :global(button) {
			transition: none;
		}
	}
</style>
