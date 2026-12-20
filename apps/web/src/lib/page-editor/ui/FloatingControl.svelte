<script lang="ts">
	import { MediaQuery } from 'svelte/reactivity';
	import type { Snippet } from 'svelte';
	let {
		children,
		expanded = false,
		fromLeft = false
	}: {
		children: Snippet;
		expanded?: boolean;
		fromLeft?: boolean;
	} = $props();
	let box = $state<HTMLElement>();
	const compact = new MediaQuery('(width < 48rem), (pointer: coarse)', false);
	let shift = $state<string>();
	// Use the original fixed corner as the measuring point. Move only the inner
	// control, never the canvas or the reference box. Freeze it while picking.
	$effect(() => {
		if (!box || !compact.current || expanded) return;
		const corner = box.parentElement!;
		const paper = document.querySelector<HTMLElement>('[data-atmo-site="editor"]');
		if (!paper) return;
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
					[right - 8, bottom - 8],
					[left + 2, (top + bottom) / 2],
					[right - 2, (top + bottom) / 2],
					[(left + right) / 2, top + 2],
					[(left + right) / 2, bottom - 2]
				]) {
					for (const el of document.elementsFromPoint(x - dx, y - dy)) {
						if (!paper?.contains(el)) continue;
						if (
							el.matches(
								'button:not([data-draggable]), input, textarea, [role=slider], [data-handle], [data-handle-hit]'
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
				[0, 56],
				[60, 0],
				[0, 112],
				[60, 56]
			]) {
				if (!cost || top - y < 64) break;
				// The wider Templates button can move up but not across into Add.
				if (fromLeft && x) continue;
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
			cancelAnimationFrame(frame);
			mutations.disconnect();
			resize.disconnect();
			window.removeEventListener('scroll', queue, true);
			window.removeEventListener('resize', queue);
		};
	});
</script>

<div
	bind:this={box}
	style:translate={compact.current ? shift : undefined}
	class="pointer-events-auto relative flex flex-col items-center"
>
	{@render children()}
</div>
