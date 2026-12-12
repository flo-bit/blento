<script lang="ts">
	import { fly } from 'svelte/transition';
	import { prefersReducedMotion } from 'svelte/motion';
	import { MediaQuery } from 'svelte/reactivity';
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
	const phone = new MediaQuery('(width < 48rem)', false);
	let shift = $state<string>();
	// Use the original fixed corner as the measuring point. Move only the inner
	// control, never the canvas or the reference box. Freeze it while picking.
	$effect(() => {
		if (!box || !phone.current || expanded) return;
		const corner = box.parentElement!;
		const paper = document.querySelector<HTMLElement>('[data-atmo-site="editor"]');
		if (!paper) return;
		corner.style.pointerEvents = 'none';
		let frame = 0;
		function place() {
			frame = 0;
			const { left, right, top, bottom } = corner.getBoundingClientRect();
			// Check a small, fixed number of viewport points rather than measuring
			// every button in a potentially very long gallery or feed on scroll.
			function obstruction(dx: number, dy: number) {
				let cost = 0;
				for (const [x, y] of [
					[(left + right) / 2, (top + bottom) / 2],
					[left + 8, top + 8],
					[right - 8, top + 8],
					[left + 8, bottom - 8],
					[right - 8, bottom - 8]
				]) {
					for (const el of document.elementsFromPoint(x - dx, y - dy)) {
						if (!paper?.contains(el)) continue;
						if (
							el.matches(
								'button:not([data-draggable]), input, textarea, [role=slider], [data-handle]'
							)
						)
							return 2;
						if (el.matches('[data-draggable], [data-inline], [contenteditable=true]')) cost = 1;
					}
				}
				return cost;
			}
			// Dense pages may have no empty spot: never cover a small action
			// just to keep the middle of a large draggable card clear.
			let cost = obstruction(0, 0);
			let best: string | undefined;
			for (const [x, y] of [
				[60, 0],
				[0, 56],
				[0, 112]
			]) {
				if (!cost || top - y < 64) break;
				const next = obstruction(x, y);
				if (next < cost) {
					cost = next;
					best = `-${x}px -${y}px`;
				}
			}
			shift = best;
		}
		function queue() {
			if (!frame) frame = requestAnimationFrame(place);
		}
		queue();
		const mutations = new MutationObserver(queue);
		mutations.observe(paper, { childList: true, subtree: true });
		const resize = new ResizeObserver(queue);
		resize.observe(paper);
		window.addEventListener('scroll', queue, true);
		window.addEventListener('resize', queue);
		return () => {
			corner.style.removeProperty('pointer-events');
			cancelAnimationFrame(frame);
			mutations.disconnect();
			resize.disconnect();
			window.removeEventListener('scroll', queue, true);
			window.removeEventListener('resize', queue);
		};
	});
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
<div
	bind:this={box}
	style:translate={phone.current ? shift : undefined}
	class="pointer-events-auto relative flex flex-col items-center"
	onkeydown={keydown}
>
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
		title={expanded ? 'Close' : 'Add'}
		class="h-11 min-w-24 gap-1.5 rounded-full! px-3 text-base shadow-[0_4px_12px_#0002,0_10px_28px_#0001] transition-transform hover:-translate-y-0.5 active:scale-95 motion-reduce:transform-none max-md:size-11 max-md:min-w-0 max-md:p-0 sm:h-12 sm:min-w-28 sm:px-5"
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
		/><span class="max-md:hidden">{expanded ? 'Close' : 'Add'}</span>
	</Button>
</div>
