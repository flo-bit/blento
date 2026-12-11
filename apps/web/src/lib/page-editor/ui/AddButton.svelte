<script lang="ts">
	// The add button in the editor dock. It opens three choices above it: an element for the
	// current section, a section, or a page. Escape or a click elsewhere puts them away.
	import { fly } from 'svelte/transition';
	import { prefersReducedMotion } from 'svelte/motion';
	import { Button, Icon } from '@atmo-dev/kit';
	import { FilePlus, LayoutTemplate, Plus, Shapes, type IconNode } from '@sketchyicons/svelte';

	export type AddKind = 'elements' | 'sections' | 'page';
	let {
		open = $bindable(false),
		ref = $bindable(null),
		onchoose
	}: {
		open?: boolean;
		/** The + itself, which the choosers point at. */
		ref?: HTMLButtonElement | null;
		onchoose: (kind: AddKind) => void;
	} = $props();

	// Top to bottom; Elements, the common one, is next to the +.
	const choices: { kind: AddKind; label: string; icon: IconNode }[] = [
		{ kind: 'page', label: 'Page', icon: FilePlus },
		{ kind: 'sections', label: 'Sections', icon: LayoutTemplate },
		{ kind: 'elements', label: 'Card', icon: Shapes }
	];
	let box = $state<HTMLElement>();
	const close = (focus = true) => {
		open = false;
		if (focus) ref?.focus();
	};
	$effect(() => {
		if (!open) return;
		// The nearest choice takes the focus, so Enter adds an element.
		box?.querySelector<HTMLElement>('[data-choice="elements"]')?.focus({ preventScroll: true });
		const outside = (event: PointerEvent) => !box?.contains(event.target as Node) && close(false);
		window.addEventListener('pointerdown', outside, true);
		return () => window.removeEventListener('pointerdown', outside, true);
	});
	const motion = (index: number) => ({
		y: 10,
		duration: prefersReducedMotion.current ? 0 : 160,
		delay: prefersReducedMotion.current ? 0 : (choices.length - 1 - index) * 35
	});
	function keydown(event: KeyboardEvent) {
		if (event.key === 'Escape') {
			event.preventDefault();
			event.stopPropagation();
			close();
			return;
		}
		const by = { ArrowUp: -1, ArrowDown: 1 }[event.key];
		if (!by || !open) return;
		event.preventDefault();
		const items = [...(box?.querySelectorAll<HTMLElement>('[data-choice], [data-plus]') ?? [])];
		const at = items.indexOf(document.activeElement as HTMLElement);
		items[(at + by + items.length) % items.length]?.focus();
	}
</script>

<!-- svelte-ignore a11y_no_static_element_interactions -->
<div bind:this={box} class="relative flex flex-col items-start" onkeydown={keydown}>
	{#if open}
		<div id="add-choices" class="absolute bottom-full left-0 flex flex-col items-start gap-2 pb-4">
			{#each choices as choice, index (choice.kind)}
				<div in:fly={motion(index)} out:fly={{ ...motion(index), delay: 0, duration: 90 }}>
					<Button
						variant="secondary"
						size="sm"
						data-choice={choice.kind}
						class="border-base-300 dark:border-base-600 dark:bg-base-800 pointer-events-auto rounded-full! border bg-white pr-4 pl-3 shadow-md"
						onclick={() => {
							close(false);
							onchoose(choice.kind);
						}}
					>
						<Icon img={choice.icon} size={16} />{choice.label}
					</Button>
				</div>
			{/each}
		</div>
	{/if}
	<Button
		bind:ref
		data-plus
		aria-label={open ? 'Close' : 'Add'}
		variant="primary"
		size="md"
		aria-expanded={open}
		aria-controls={open ? 'add-choices' : undefined}
		class="gap-1 rounded-full! px-4"
		onclick={() => (open = !open)}
	>
		<Icon
			img={Plus}
			size={20}
			class={[
				'transition-transform duration-150 motion-reduce:transition-none',
				open && 'rotate-45'
			]}
		/>
		{open ? 'Close' : 'Add'}
	</Button>
</div>
