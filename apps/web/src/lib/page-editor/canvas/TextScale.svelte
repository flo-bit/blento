<script lang="ts">
	import { Icon } from '@atmo-dev/kit';
	import { AArrowUp } from '@sketchyicons/svelte';
	import type { PageNode } from '@atmo-dev/kit/page';
	import { textSizeClasses as headings } from '#lib/page/cards/section/styles.ts';
	import { textSizeClasses as body } from '#lib/page/cards/text/styles.ts';
	import type { EditorState } from '../editor.svelte.ts';
	let {
		ed,
		node,
		preview,
		row = false
	}: {
		ed: EditorState;
		node: PageNode;
		preview: (value?: number) => void;
		row?: boolean;
	} = $props();
	const heading = $derived(ed.typeOf(node)?.type === 'section');
	const start = $derived(Number(ed.settingsOf(node).textSize ?? (heading ? 1 : 0)));
	const max = $derived((heading ? headings : body).length - 1);
	let drag = $state.raw<{
		id: number;
		y: number;
		handle: HTMLElement;
		original: PageNode;
		page: string;
	}>();
	let draft = $state<number>();
	const current = $derived(draft ?? start);
	function apply(textSize: number) {
		if (textSize === start || ed.selected !== node.id || ed.find(node.id)?.node !== node) return;
		const result = ed.core.run('editCard', {
			page: ed.open,
			node: node.id,
			settings: { ...ed.settingsOf(node), textSize }
		});
		if ('error' in result) ed.say(result.error.message);
	}
	function begin(e: PointerEvent & { currentTarget: HTMLElement }) {
		if (!e.isPrimary || e.button !== 0 || drag) return;
		e.preventDefault();
		e.stopPropagation();
		const handle = e.currentTarget;
		handle.focus({ preventScroll: true });
		handle.setPointerCapture(e.pointerId);
		drag = { id: e.pointerId, y: e.clientY, handle, original: node, page: ed.open };
	}
	function move(e: PointerEvent) {
		if (!drag || drag.id !== e.pointerId) return;
		const distance = drag.y - e.clientY;
		if (draft === undefined && Math.abs(distance) < 5) return;
		draft = Math.min(max, Math.max(0, start + Math.round(distance / 20)));
		preview(draft);
	}
	function cancel() {
		if (!drag) return;
		const { handle, id } = drag;
		drag = undefined;
		draft = undefined;
		preview();
		if (handle.hasPointerCapture(id)) handle.releasePointerCapture(id);
	}
	function finish(e: PointerEvent) {
		if (!drag || drag.id !== e.pointerId) return;
		const valid = drag.page === ed.open && drag.original === node;
		const next = draft ?? (start === max ? 0 : start + 1);
		cancel();
		if (valid) apply(next);
	}
	function keys(e: KeyboardEvent) {
		if (e.key === 'Escape' && drag) {
			e.preventDefault();
			e.stopPropagation();
			cancel();
			return;
		}
		const next: Record<string, number> = {
			ArrowDown: start - 1,
			ArrowLeft: start - 1,
			ArrowUp: start + 1,
			ArrowRight: start + 1,
			Home: 0,
			End: max,
			Enter: (start + 1) % (max + 1),
			' ': (start + 1) % (max + 1)
		};
		if (!Object.hasOwn(next, e.key)) return;
		e.stopPropagation();
		e.preventDefault();
		if (!drag) apply(Math.max(0, Math.min(max, next[e.key])));
	}
</script>

<svelte:window onblur={cancel} />
<div
	role="slider"
	tabindex="0"
	aria-label="Text size"
	aria-orientation="vertical"
	aria-valuemin={1}
	aria-valuemax={max + 1}
	aria-valuenow={current + 1}
	title="Drag up or down to resize text, or tap to cycle"
	data-text-scale
	class={[
		'card-action absolute z-10 touch-none select-none',
		row ? '-top-3 right-6' : '-bottom-3 -left-3'
	]}
	onpointerdown={begin}
	onpointermove={move}
	onpointerup={finish}
	onpointercancel={cancel}
	onlostpointercapture={cancel}
	onblur={cancel}
	onkeydown={keys}
	onclick={(e) => e.stopPropagation()}
>
	<Icon img={AArrowUp} size={16} />
	{#if drag}<span
			class={[
				'pointer-events-none absolute rounded-md bg-black px-2 py-1 font-sans text-xs text-white',
				row ? 'right-full mr-1' : 'left-full ml-1'
			]}
		>
			{current + 1}/{max + 1}
		</span>{/if}
</div>

<style>
	[data-text-scale] {
		cursor: ns-resize !important;
	}
</style>
