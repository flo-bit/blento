<script lang="ts">
	// The one add button, in the corner. It opens three choices above it: an element for the
	// current section, a section, or a page. Escape or a click elsewhere puts them away.
	import { fly } from 'svelte/transition';
	import { prefersReducedMotion } from 'svelte/motion';
	import { Button, Icon, IconButton } from '@atmo-dev/kit';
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
		{ kind: 'elements', label: 'Elements', icon: Shapes }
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
<div
	bind:this={box}
	class="pointer-events-none fixed right-5 bottom-5 z-30 flex flex-col items-end gap-2"
	onkeydown={keydown}
>
	{#if open}
		<div id="add-choices" class="flex flex-col items-end gap-2">
			{#each choices as choice, index (choice.kind)}
				<div in:fly={motion(index)} out:fly={{ ...motion(index), delay: 0, duration: 90 }}>
					<Button
						variant="secondary"
						size="sm"
						data-choice={choice.kind}
						class="pointer-events-auto rounded-full pr-4 pl-3 shadow-sm"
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
	<IconButton
		bind:ref
		data-plus
		label={open ? 'Close' : 'Add'}
		variant="primary"
		size="lg"
		aria-expanded={open}
		aria-controls={open ? 'add-choices' : undefined}
		class="pointer-events-auto size-14 rounded-full shadow-md"
		onclick={() => (open = !open)}
	>
		<Icon
			img={Plus}
			size={26}
			class={[
				'transition-transform duration-150 motion-reduce:transition-none',
				open && 'rotate-45'
			]}
		/>
	</IconButton>
</div>
