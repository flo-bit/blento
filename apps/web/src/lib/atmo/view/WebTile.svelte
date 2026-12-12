<script lang="ts">
	import { untrack } from 'svelte';
	import { Icon } from '@atmo-dev/kit';
	import { Blocks, Play, X } from '@sketchyicons/svelte';
	import type { TilePointer } from '@atmo-dev/kit/tiles-data';
	import { safeHref } from '#lib/page/safe.ts';
	import { tileUrl } from '#lib/page/webtile.ts';
	let {
		pointer,
		title,
		editing = false
	}: { pointer: TilePointer; title: string; editing?: boolean } = $props();
	let root: HTMLDivElement;
	let box: HTMLDivElement;
	let prompts: HTMLDivElement;
	let phase = $state<'idle' | 'loading' | 'running' | 'stopped' | 'failed'>('idle');
	let name = $state('');
	let attempt = $state(0);
	let stop = $state<() => void>();
	$effect(() => {
		if (editing || root.closest('[data-atmo-site][data-editing]')) return;
		// Body keys the player by URI and CID. Rebuilding the same leaf for a
		// layout change must not restart a running (or explicitly stopped) app.
		const target = untrack(() => pointer);
		const requested = attempt;
		const controller = new AbortController();
		const { signal } = controller;
		let active = false;
		let timer: ReturnType<typeof setTimeout>;
		let visible = false;
		let resumeOnReturn = false;
		function close(next: 'stopped' | 'failed' | 'idle' = 'stopped') {
			active = false;
			clearTimeout(timer);
			controller.abort();
			phase = next;
		}
		stop = () => close();
		async function start() {
			if (active || signal.aborted || document.hidden) return;
			active = true;
			phase = 'loading';
			try {
				const { runTile } = await import('./run-tile.ts');
				if (signal.aborted) return;
				await runTile(target, box, prompts, signal, {
					onload: (title) => {
						name = title;
						phase = 'running';
					},
					onstop: () => close(),
					onerror: () => close('failed')
				});
			} catch {
				if (!signal.aborted) close('failed');
			}
		}
		// Run in place when visible. A tile scrolled away is reclaimed, not left
		// playing underneath another page. Eviction or an explicit stop needs a tap.
		function visibility() {
			clearTimeout(timer);
			if (visible && !document.hidden) {
				if (resumeOnReturn) {
					resumeOnReturn = false;
					attempt++;
				} else void start();
			} else if (active)
				timer = setTimeout(
					() => {
						resumeOnReturn = true;
						close('idle');
					},
					document.hidden ? 30000 : 3000
				);
		}
		const observer = new IntersectionObserver(([entry]) => {
			visible = entry.isIntersecting;
			visibility();
		});
		observer.observe(root);
		document.addEventListener('visibilitychange', visibility);
		if (requested) void start();
		return () => {
			clearTimeout(timer);
			controller.abort();
			observer.disconnect();
			document.removeEventListener('visibilitychange', visibility);
		};
	});
</script>

<div bind:this={root} class="relative size-full overflow-hidden" data-webtile={phase}>
	<div class="relative size-full" bind:this={box}></div>
	<div class="prompts" bind:this={prompts}></div>
	{#if phase !== 'running'}
		<div
			class="absolute inset-0 flex flex-col items-center justify-center gap-2 p-3 text-center text-sm"
		>
			<Icon img={Blocks} size={24} />
			{#if editing}
				<strong class="line-clamp-2 max-w-full wrap-anywhere">{title}</strong>
				<span class="text-xs opacity-70">Runs in Preview</span>
			{:else}
				<a
					class="line-clamp-2 max-w-full wrap-anywhere underline"
					href={safeHref(tileUrl(pointer))}
					target="_blank"
					rel="noopener noreferrer"
				>
					{name || title} ↗
				</a>
				{#if phase === 'failed'}<span class="text-xs">WebTile unavailable</span>{/if}
				{#if phase === 'failed' || phase === 'stopped'}
					<button
						type="button"
						class="flex cursor-pointer items-center gap-1 rounded-full border px-3 py-1"
						onclick={() => attempt++}
					>
						<Icon img={Play} size={14} />{phase === 'failed' ? 'Retry' : 'Start'}
					</button>
				{:else if phase === 'loading'}<span role="status" class="text-xs">Loading…</span>{/if}
			{/if}
		</div>
	{/if}
	{#if phase === 'running' || phase === 'loading'}
		<button
			type="button"
			aria-label="Stop WebTile"
			class="absolute top-2 right-2 z-10 grid size-8 cursor-pointer place-items-center rounded-full bg-black/60 text-white"
			onclick={() => stop?.()}
		>
			<Icon img={X} size={16} />
		</button>
	{/if}
</div>

<style>
	[data-webtile] :global(iframe) {
		display: block;
		border: 0;
		width: 100%;
		height: 100% !important;
	}
	.prompts :global(dialog) {
		margin: auto;
		max-width: min(26rem, 92vw);
		border-radius: 1rem;
		padding: 1rem;
		overflow-wrap: anywhere;
	}
	.prompts :global(dialog::backdrop) {
		background: #0007;
	}
	.prompts :global(button),
	.prompts :global(a) {
		display: inline-block;
		padding: 0.75rem;
		cursor: pointer;
		text-decoration: underline;
	}
</style>
