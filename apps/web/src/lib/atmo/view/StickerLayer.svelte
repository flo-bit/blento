<script lang="ts">
	import type { Snippet } from 'svelte';
	import Artwork from '#lib/page-blocks/stickers/Artwork.svelte';
	import {
		forDevice,
		measureSubjects,
		stickerSubjects,
		stickerPaper,
		position,
		type StickerTarget as Target,
		type PlacedSticker,
		type Pose,
		type Rect,
		type Point
	} from '#lib/page/stickers.ts';
	import { cellStyle } from '#lib/page/safe.ts';

	let {
		stickers,
		phone,
		controls,
		draft,
		selected
	}: {
		stickers: PlacedSticker[];
		phone: boolean;
		controls?: Snippet<[string, Pose, Point, Rect, Target[]]>;
		draft?: { id: string; pose: Pose };
		selected?: string | null;
	} = $props();
	let marker = $state<HTMLElement>();
	let layout = $state.raw<{ page: Rect; targets: Target[] }>();
	// Both renderers use their actual content bounds: fonts, reordered rows and
	// late image loads can move an anchor without changing the viewport size.
	$effect(() => {
		const root = marker?.parentElement;
		if (!root) return;
		const editing = !!controls;
		const ids = stickers.flatMap((s) => forDevice(s, phone ? 'default' : 'wide').anchor?.id ?? []);
		let frame = 0;
		const editor = root.dataset.atmoSite === 'editor';
		function measure() {
			if (!root) return;
			const bounds = root.getBoundingClientRect();
			const scale = bounds.width / root.offsetWidth;
			if (!scale) return;
			const targets = measureSubjects(root, bounds, editing ? undefined : ids);
			layout = {
				page: { left: 0, top: 0, width: root.offsetWidth, height: root.offsetHeight },
				targets
			};
			// A FLIP reorder changes visual bounds without a resize or another
			// mutation. Follow finite editor transitions through the final frame.
			if (
				editor &&
				(editing || ids.length) &&
				root.getAnimations({ subtree: true }).some((a) => {
					const effect = a.effect;
					return (
						a.playState === 'running' &&
						effect instanceof KeyframeEffect &&
						effect.target &&
						!effect.target.closest('[data-sticker-layer]') &&
						Number.isFinite(effect.getComputedTiming().endTime)
					);
				})
			)
				schedule();
		}
		function schedule() {
			cancelAnimationFrame(frame);
			frame = requestAnimationFrame(measure);
		}
		const resize = new ResizeObserver(schedule);
		function observe() {
			resize.disconnect();
			resize.observe(root!);
			if (editing || ids.length)
				for (const el of root!.querySelectorAll(
					`${stickerSubjects},${stickerPaper},[data-flip-id],[id]`
				))
					resize.observe(el);
		}
		const mutations = new MutationObserver((changes) => {
			if (
				!changes.some(
					(c) => !(c.target as Element).closest?.('[data-sticker-layer],[data-sticker-guide]')
				)
			)
				return;
			if (changes.some((c) => c.type === 'childList')) observe();
			schedule();
		});
		if (editing || ids.length)
			mutations.observe(root, {
				childList: true,
				subtree: true,
				attributes: true,
				attributeFilter: ['style', 'open', 'data-layout', 'data-media-id']
			});
		if (editor) root.addEventListener('transitionrun', schedule);
		root.addEventListener('transitionend', schedule);
		observe();
		measure();
		return () => {
			cancelAnimationFrame(frame);
			resize.disconnect();
			mutations.disconnect();
			root.removeEventListener('transitionrun', schedule);
			root.removeEventListener('transitionend', schedule);
		};
	});
</script>

<div
	bind:this={marker}
	data-sticker-layer
	class="pointer-events-none absolute inset-0"
	aria-hidden={!controls || undefined}
>
	{#each stickers as sticker (sticker.leaf.id)}
		{@const id = sticker.leaf.id}
		{@const pose = draft?.id === id ? draft.pose : forDevice(sticker, phone ? 'default' : 'wide')}
		{@const target = layout?.targets.find((t) => t.id === pose.anchor?.id)}
		{@const center = layout && position(pose, layout.page, target)}
		<div
			data-artwork={id}
			class="absolute -translate-x-1/2 -translate-y-1/2 select-none"
			style={cellStyle({
				left: center ? `${center.x}px` : `${pose.x / 10}%`,
				top: `${center?.y ?? pose.y}px`,
				width: `${pose.size}px`,
				height: `${pose.size}px`,
				'--angle': pose.angle,
				'z-index': pose.behind ? -1 : selected === id ? 17 : 15
			})}
		>
			<Artwork leaf={sticker.leaf} ref={sticker.ref} editing={!!controls} />
		</div>
		{#if controls && center && layout}
			{@render controls(id, pose, center, layout.page, layout.targets)}
		{/if}
	{/each}
</div>

<style>
	[data-artwork] {
		rotate: calc(var(--angle) * 1deg);
	}
</style>
