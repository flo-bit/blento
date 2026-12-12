<script lang="ts">
	import { onDestroy } from 'svelte';
	import { Icon } from '@atmo-dev/kit';
	import { Move } from '@sketchyicons/svelte';
	import { positions } from './story.ts';
	let {
		shared,
		position,
		preview,
		commit
	}: {
		shared: number;
		position?: number;
		preview: (p?: number) => void;
		commit: (p?: number) => void;
	} = $props();
	let root: HTMLDivElement, trigger: HTMLButtonElement;
	let open = $state(false);
	let drag: { id: number; x: number; y: number; rect: DOMRect } | undefined;
	let pending = $state<number>();
	let moved = false;
	const current = $derived(position ?? shared);
	function stop() {
		drag = undefined;
		pending = undefined;
		preview();
	}
	onDestroy(() => {
		if (pending !== undefined) preview();
	});
	function dismissOutside(e: Event) {
		if (open && !root.contains(e.target as Node)) open = false;
	}
	function close() {
		open = false;
		stop();
		trigger.focus({ preventScroll: true });
	}
	function choose(next?: number) {
		if (next !== position) commit(next);
		close();
	}
	function down(e: PointerEvent) {
		if (e.button !== 0 || !e.isPrimary || drag) return;
		e.stopPropagation();
		moved = false;
		trigger.setPointerCapture(e.pointerId);
		drag = { id: e.pointerId, x: e.clientX, y: e.clientY, rect: root.getBoundingClientRect() };
	}
	function move(e: PointerEvent) {
		if (!drag || drag.id !== e.pointerId) return;
		if (!moved && Math.hypot(e.clientX - drag.x, e.clientY - drag.y) < 6) return;
		moved = true;
		open = false;
		const { left, top, width, height } = drag.rect;
		const third = (n: number) => Math.max(0, Math.min(2, Math.floor(n * 3)));
		pending = third((e.clientX - left) / width) + 3 * third((e.clientY - top) / height);
		preview(pending);
	}
</script>

<svelte:window
	onpointerdown={dismissOutside}
	onfocusin={dismissOutside}
	onkeydown={(e) => {
		if ((open || drag) && e.key === 'Escape') {
			e.preventDefault();
			e.stopPropagation();
			close();
		}
	}}
/>
<div class="phone-position pointer-events-none absolute inset-0 z-20" bind:this={root}>
	{#if pending !== undefined}
		<div class="absolute inset-0 grid grid-cols-3 grid-rows-3" aria-hidden="true">
			{#each positions as name, i (name)}<span
					class={['border border-white/40', pending === i && 'bg-white/15']}
				></span>{/each}
		</div>
	{/if}
	<div class="pointer-events-auto absolute top-3 left-3 flex items-start gap-1">
		<button
			type="button"
			class="card-action size-8 cursor-grab touch-none"
			bind:this={trigger}
			title="Drag or tap to position text on phone"
			aria-label="Phone text position"
			aria-expanded={open}
			onpointerdown={down}
			onpointermove={move}
			onpointerup={(e) => {
				if (drag?.id === e.pointerId) {
					if (pending !== undefined) choose(pending);
					else stop();
				}
			}}
			onlostpointercapture={stop}
			onclick={(e) => {
				e.stopPropagation();
				if (!moved || e.detail === 0) open = !open;
				moved = false;
			}}
		>
			<Icon img={Move} size={16} />
		</button>
		{#if open}
			<div
				role="group"
				aria-label="Position text on phone"
				class="grid grid-cols-3 rounded-xl bg-black/80 p-1 text-white shadow-sm backdrop-blur-md"
			>
				{#each positions as name, i (name)}
					<button
						type="button"
						class="grid size-8 cursor-pointer place-items-center rounded-lg hover:bg-white/20 aria-pressed:bg-white aria-pressed:text-black"
						title={name}
						aria-label={name}
						aria-pressed={i === current}
						onclick={() => choose(i)}
					>
						<span class="size-1.5 rounded-full bg-current"></span>
					</button>
				{/each}
				<button
					type="button"
					class="col-span-3 h-8 cursor-pointer rounded-lg text-xs font-medium hover:bg-white/20 disabled:opacity-60"
					disabled={position === undefined}
					onclick={() => choose(undefined)}
				>
					Use shared
				</button>
			</div>
		{/if}
	</div>
</div>

<style>
	:global(.hero:has(.reposition)) .phone-position {
		display: none;
	}
</style>
