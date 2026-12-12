<script lang="ts">
	import { fly } from 'svelte/transition';
	import { prefersReducedMotion } from 'svelte/motion';
	import { Button, Icon } from '@atmo-dev/kit';
	import { FilePlus, LayoutTemplate, Plus, Shapes, Sticker } from '@sketchyicons/svelte';
	import type { AddKind } from '../editor.svelte.ts';
	let {
		open = $bindable(false),
		ref = $bindable(null),
		active,
		advanced,
		cards,
		onchoose,
		onclose
	}: {
		open?: boolean;
		ref?: HTMLButtonElement | null;
		active: boolean;
		advanced: boolean;
		cards: boolean;
		onchoose: (kind: AddKind) => void;
		onclose: () => void;
	} = $props();
	const choices = [
		{ kind: 'page', label: 'Page', icon: FilePlus },
		{ kind: 'sections', label: 'Sections', icon: LayoutTemplate },
		{ kind: 'sticker', label: 'Sticker', icon: Sticker },
		{ kind: 'elements', label: 'Card', icon: Shapes }
	] as const;
	let visible = $derived(
		choices.filter(
			({ kind }) =>
				kind === 'page' || kind === 'sticker' || (kind === 'sections' ? advanced : cards)
		)
	);
	let box = $state<HTMLElement>();
	let expanded = $derived(open || active);
	$effect(() => {
		if (!open) return;
		box?.querySelector<HTMLElement>('[data-choice]:last-child')?.focus({ preventScroll: true });
		const outside = (event: PointerEvent) => {
			if (!box?.contains(event.target as Node)) open = false;
		};
		window.addEventListener('pointerdown', outside, true);
		return () => window.removeEventListener('pointerdown', outside, true);
	});
	function keydown(event: KeyboardEvent) {
		if (!open) return;
		if (event.key === 'Escape') {
			event.preventDefault();
			event.stopPropagation();
			open = false;
			ref?.focus();
			return;
		}
		const by = { ArrowUp: -1, ArrowDown: 1 }[event.key];
		if (!by) return;
		event.preventDefault();
		const buttons = [...(box?.querySelectorAll<HTMLElement>('[data-choice], [data-plus]') ?? [])];
		const index = buttons.indexOf(document.activeElement as HTMLElement);
		buttons[(index + by + buttons.length) % buttons.length]?.focus();
	}
</script>

<!-- svelte-ignore a11y_no_static_element_interactions -->
<div bind:this={box} class="relative flex flex-col items-center" onkeydown={keydown}>
	{#if open}
		<div
			id="add-choices"
			in:fly={{ y: 8, duration: prefersReducedMotion.current ? 0 : 140 }}
			class="border-base-300/80 dark:border-base-700 dark:bg-base-900 absolute right-0 bottom-full mb-3 flex w-40 flex-col gap-0.5 rounded-2xl border bg-white p-1.5 shadow-[0_8px_32px_#0002]"
		>
			{#each visible as choice (choice.kind)}
				<Button
					variant="ghost"
					data-choice={choice.kind}
					class="w-full justify-start gap-3 rounded-xl! px-3 py-2.5"
					onclick={() => {
						open = false;
						onchoose(choice.kind);
					}}
				>
					<Icon img={choice.icon} size={18} />{choice.label}
				</Button>
			{/each}
		</div>
	{/if}
	<Button
		bind:ref
		data-plus
		aria-label={expanded ? 'Close' : 'Add'}
		aria-expanded={expanded}
		aria-controls={open ? 'add-choices' : undefined}
		class="h-11 min-w-24 gap-1.5 rounded-full! px-3 text-base shadow-[0_4px_12px_#0002,0_10px_28px_#0001] transition-transform hover:-translate-y-0.5 active:scale-95 motion-reduce:transform-none sm:h-12 sm:min-w-28 sm:px-5"
		onclick={() => {
			if (active) onclose();
			else if (visible.length === 1) onchoose('page');
			else open = !open;
		}}
	>
		<Icon
			img={Plus}
			size={21}
			class={[
				'transition-transform duration-150 motion-reduce:transition-none',
				expanded && 'rotate-45'
			]}
		/>{expanded ? 'Close' : 'Add'}
	</Button>
</div>
