<script lang="ts">
	import { Icon, ToggleGroup, ToggleGroupItem } from '@atmo-dev/kit';
	import { Check } from '@sketchyicons/svelte';
	import { accentNames } from '@atmo-dev/kit/page-theme';
	import type { PageNode } from '@atmo-dev/kit/page';
	import { nodeColor } from '#lib/page/theme.ts';
	import type { EditorState } from '../editor.svelte.ts';

	let {
		ed,
		node,
		surface,
		button
	}: {
		ed: EditorState;
		node: PageNode;
		surface: string;
		button: boolean;
	} = $props();
	const id = $props.id();
	const options = $derived([
		{ value: 'base', label: 'Plain' },
		{ value: 'accent', label: 'Accent' },
		{ value: 'transparent', label: button ? 'Theme' : 'None' },
		{ value: 'custom', label: 'Custom' }
	]);
	const own = $derived(nodeColor(node.style?.color));
	const mode = $derived(
		own.name || own.style
			? 'custom'
			: surface === 'accent' || surface === 'transparent'
				? surface
				: 'base'
	);
	// Browsing colors must not change the document or create an Undo step.
	let expanded = $derived(mode === 'custom');
	// On a phone the swatches open below the fold of the sheet. Only follow a choice made here,
	// so a card that already has its own colour still opens at the top.
	let picked = false;
	function reveal(el: HTMLElement) {
		if (picked) el.scrollIntoView({ block: 'nearest' });
	}
	function choose(value: string) {
		if (!value) {
			expanded = mode === 'custom' && !expanded;
			return;
		}
		expanded = value === 'custom';
		picked = expanded;
		if (!expanded && value !== mode) ed.setCardColor(node, value);
	}
</script>

<div class="grid gap-2">
	<ToggleGroup
		aria-label="Colour"
		class="grid w-full grid-cols-4 gap-1 bg-transparent! p-0 shadow-none!"
		bind:value={() => (expanded ? 'custom' : mode), choose}
	>
		{#each options as option (option.value)}
			{@const custom = option.value === 'custom'}
			<ToggleGroupItem
				value={option.value}
				aria-controls={custom && expanded ? id : undefined}
				class="group/paint hover:bg-base-100 dark:hover:bg-base-700/50 data-[state=on]:bg-base-100! dark:data-[state=on]:bg-base-700/60! data-[state=on]:text-base-950 dark:data-[state=on]:text-base-50 grid min-w-0 justify-items-center gap-1.5 rounded-xl! px-1 py-2"
			>
				<span
					data-card-palette
					aria-hidden="true"
					class="sample motion-safe:transition-transform motion-safe:group-hover/paint:-translate-y-0.5"
				>
					<span
						data-theme-scope
						style={custom ? own.style : undefined}
						class={[
							'paint',
							option.value,
							custom && own.name,
							custom && mode !== 'custom' && 'wheel',
							option.value === 'transparent' && button && 'default-button'
						]}
					>
						{#if option.value === mode}
							<Icon img={Check} size={17} />
						{/if}
					</span>
				</span>
				{option.label}
			</ToggleGroupItem>
		{/each}
	</ToggleGroup>
	{#if expanded}
		<div
			{id}
			{@attach reveal}
			data-card-palette
			role="radiogroup"
			aria-label="Card colour"
			class="grid scroll-mb-4 grid-cols-6 motion-safe:transition-opacity motion-safe:duration-150 motion-safe:starting:opacity-0"
		>
			{#each accentNames as color (color)}
				<label
					class="group/swatch grid h-11 cursor-pointer place-items-center rounded-lg"
					title={color}
				>
					<input
						type="radio"
						class="peer sr-only"
						name={id}
						value={color}
						aria-label={color}
						checked={own.name === color}
						onchange={() => ed.setCardColor(node, color)}
					/>
					<span
						aria-hidden="true"
						data-theme-scope
						class={[
							'swatch grid size-8 place-items-center rounded-full outline-offset-2 peer-checked:outline-2 peer-focus-visible:outline-2 peer-focus-visible:outline-dashed motion-safe:transition-transform motion-safe:group-hover/swatch:scale-105 motion-safe:group-active/swatch:scale-95',
							color
						]}
					>
						{#if own.name === color}<Icon img={Check} size={17} />{/if}
					</span>
				</label>
			{/each}
		</div>
	{/if}
</div>

<style>
	.sample {
		width: min(100%, 2.75rem);
		height: 1.875rem;
		border-radius: 0.6rem;
		background: var(--theme-page-bg);
	}
	.paint {
		display: grid;
		place-items: center;
		width: 100%;
		height: 100%;
		border-radius: inherit;
		box-shadow: inset 0 0 0 1px #0001;
	}
	.base {
		background: var(--theme-card-bg);
		color: var(--theme-card-text);
		box-shadow: inset 0 0 0 1px color-mix(in srgb, currentColor 20%, transparent);
	}
	.accent,
	.custom,
	.swatch {
		background: var(--theme-card-accent-bg);
		color: var(--theme-card-accent-text);
	}
	.swatch {
		outline-color: var(--color-base-500);
	}
	.transparent {
		background: repeating-conic-gradient(#8884 0 25%, transparent 0 50%) 0 0 / 10px 10px;
		color: var(--theme-text);
	}
	.default-button {
		background: var(--theme-button-bg);
		color: var(--theme-button-text);
	}
	.wheel {
		background: linear-gradient(115deg, #fc7281, #ffbb51, #a4d964, #50ccec, #a084ff, #ed74cd);
		color: #171717;
	}
</style>
