<script lang="ts">
	import { Icon } from '@atmo-dev/kit';
	import { ChevronLeft, ChevronRight, X, ArrowUpRight } from '@sketchyicons/svelte';
	import { onMount } from 'svelte';
	import type { Photo } from './media.ts';
	let { items, start, close }: { items: Photo[]; start: number; close: () => void } = $props();
	let dialog: HTMLDialogElement;
	let index = $state(0);
	let item = $derived(items[index]);
	let swipe: { x: number; y: number; id: number } | undefined;
	onMount(() => {
		index = start;
		dialog.showModal();
		return () => dialog.close();
	});
	function move(delta: number) {
		index = (index + delta + items.length) % items.length;
	}
	function keys(event: KeyboardEvent) {
		if (event.key === 'Escape') {
			event.stopPropagation();
			return;
		}
		if (event.metaKey || event.ctrlKey || event.altKey) return;
		if (event.key === 'ArrowRight') move(1);
		else if (event.key === 'ArrowLeft') move(-1);
		else if (event.key === 'Home') index = 0;
		else if (event.key === 'End') index = items.length - 1;
		else return;
		event.preventDefault();
		event.stopPropagation();
	}
</script>

<dialog class="media-open" bind:this={dialog} aria-label="Gallery" onkeydown={keys} onclose={close}>
	{#if item}
		<div
			class="stage"
			role="group"
			aria-label="Photo"
			onpointerdown={(e) => {
				swipe = e.isPrimary ? { x: e.clientX, y: e.clientY, id: e.pointerId } : undefined;
				e.currentTarget.setPointerCapture(e.pointerId);
			}}
			onpointercancel={() => (swipe = undefined)}
			onpointerup={(e) => {
				if (!swipe || swipe.id !== e.pointerId) return;
				const x = e.clientX - swipe.x;
				const y = e.clientY - swipe.y;
				swipe = undefined;
				if (Math.abs(x) > 42 && Math.abs(x) > Math.abs(y) * 1.3) move(x > 0 ? -1 : 1);
				else if (Math.abs(y) > 90 && Math.abs(y) > Math.abs(x) * 1.5) dialog.close();
			}}
		>
			{#key item.id}<img src={item.src} alt={item.alt} draggable="false" />{/key}
		</div>
		<div class="info" aria-live="polite" aria-atomic="true">
			<span>{index + 1} / {items.length}</span>
			{#if item.caption}<span class="description">{item.caption}</span>{/if}
			{#if item.href}<a
					href={item.href}
					target="_blank"
					rel="noopener noreferrer"
					aria-label="Open link"
				>
					<Icon img={ArrowUpRight} size={19} />
				</a>{/if}
		</div>
	{/if}
	<button class="close" type="button" aria-label="Close gallery" onclick={() => dialog.close()}>
		<Icon img={X} size={21} />
	</button>
	{#if items.length > 1}
		<button class="prev" type="button" aria-label="Previous photo" onclick={() => move(-1)}>
			<Icon img={ChevronLeft} size={23} />
		</button>
		<button class="next" type="button" aria-label="Next photo" onclick={() => move(1)}>
			<Icon img={ChevronRight} size={23} />
		</button>
	{/if}
</dialog>

<style>
	:global(html:has(dialog.media-open[open])) {
		overflow: hidden;
	}
	dialog {
		padding: 0;
		margin: 0;
		max-width: none;
		max-height: none;
		width: 100%;
		height: 100dvh;
		color: #fff;
		background: #09090bf7;
		overscroll-behavior: contain;
		border: 0;
	}
	dialog[open] {
		display: flex;
		flex-direction: column;
	}
	dialog::backdrop {
		background: #09090b;
	}
	.stage {
		flex: 1;
		min-height: 0;
		display: grid;
		place-items: center;
		touch-action: pinch-zoom;
		user-select: none;
		position: relative;
	}
	img {
		position: absolute;
		inset: 0;
		width: 100%;
		height: 100%;
		object-fit: contain;
	}
	.info {
		display: flex;
		align-items: center;
		gap: 1rem;
		padding: 10px 20px max(10px, env(safe-area-inset-bottom));
		min-height: 60px;
		font-size: 14px;
		line-height: 1.45;
	}
	.info span:first-child {
		font-variant-numeric: tabular-nums;
		opacity: 0.7;
		white-space: nowrap;
	}
	.description {
		overflow-wrap: anywhere;
		max-height: 23dvh;
		overflow: auto;
	}
	button,
	a {
		display: grid;
		place-items: center;
		width: 44px;
		height: 44px;
		flex-shrink: 0;
		border-radius: 99px;
		background: #18181b99;
		color: white;
		cursor: pointer;
		backdrop-filter: blur(12px);
	}
	a {
		margin-left: auto;
		background: #ffffff20;
	}
	button {
		position: absolute;
		top: calc(50% - 44px);
	}
	.close {
		top: max(12px, env(safe-area-inset-top));
		right: 12px;
	}
	.prev {
		left: 12px;
	}
	.next {
		right: 12px;
	}
	button:hover,
	a:hover {
		background: #52525bcc;
	}
</style>
