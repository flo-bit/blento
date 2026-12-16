<script lang="ts">
	import { untrack } from 'svelte';
	import { Icon } from '@atmo-dev/kit';
	import { ArrowUpRight, Blocks, Play, RotateCcw, X } from '@sketchyicons/svelte';
	import { tileSupport, type TilePointer } from '@atmo-dev/kit/tiles-data';
	import { safeHref, safeSrc } from '#lib/page/safe.ts';
	import { tileUrl } from '#lib/page/webtile.ts';
	let {
		pointer,
		title,
		editing = false,
		trial = false,
		id = ''
	}: {
		pointer: TilePointer;
		/** The card's id: an explicit Stop is kept for it while the page is open. */
		id?: string;
		title: string;
		editing?: boolean;
		/** Tried in the picker: started at once, ready for input. */
		trial?: boolean;
	} = $props();
	let root: HTMLDivElement;
	let box: HTMLDivElement;
	let prompts: HTMLDivElement;
	// idle: not started (server render, out of view); waiting: in view, no room yet.
	let phase = $state<'idle' | 'waiting' | 'loading' | 'running' | 'stopped' | 'failed'>('idle');
	let problem = $state('');
	let name = $state('');
	let screenshot = $state<string>();
	let stop = $state<() => void>();
	let retry = $state<() => void>();
	let force = $state<() => void>();
	const href = $derived(safeHref(tileUrl(pointer)));
	const label = $derived(name || title);

	$effect(() => {
		// Body keys the player by URI and CID. Rebuilding the same leaf for a layout change must
		// not restart a running (or explicitly stopped) app.
		const target = untrack(() => pointer);
		const now = untrack(() => trial);
		const memory = now ? '' : `${untrack(() => id)} ${target.uri}`;
		if (!tileSupport().supported) {
			phase = 'failed';
			problem = 'This browser can’t run WebTiles.';
			return;
		}
		const key = {};
		let run: AbortController | undefined;
		let disposed = false;
		let visible = false;
		let away: ReturnType<typeof setTimeout> | undefined;
		let schedule: import('./tile-schedule.ts').TileSchedule | undefined;
		let contained = true;
		let retried = false;
		let again: ReturnType<typeof setTimeout> | undefined;

		function close(next: typeof phase, message = '') {
			run?.abort();
			run = undefined;
			clearTimeout(away);
			if (!disposed) {
				phase = next;
				problem = message;
			}
			schedule?.ended(key);
		}
		async function start() {
			if (run || disposed) return;
			const controller = new AbortController();
			run = controller;
			const { signal } = controller;
			phase = 'loading';
			problem = '';
			try {
				const { runTile } = await import('./run-tile.ts');
				if (signal.aborted) return;
				await runTile(
					target,
					box,
					prompts,
					signal,
					{
						onload: () => {
							if (signal.aborted) return;
							phase = 'running';
							retried = false;
							schedule?.started(key);
						},
						// Stopped by the tile or a guard: it stays stopped until asked again.
						onstop: (message) => {
							if (signal.aborted) return;
							schedule?.want(key, false);
							close(message ? 'failed' : 'stopped', message);
						},
						onerror: (message, code) => {
							if (signal.aborted) return;
							schedule?.want(key, false);
							// Chromium can refuse a tile's worker once when it starts just after others
							// closed; a second start goes through (as Kit's player does it).
							if (!retried && (code === 'worker' || code === 'frame')) {
								retried = true;
								close('loading');
								again = setTimeout(() => schedule?.want(key, true), 1500);
								return;
							}
							close('failed', message);
						}
					},
					{ engaged: now }
				);
			} catch {
				if (!signal.aborted) {
					schedule?.want(key, false);
					close('failed', 'This mini-app could not be loaded. Try again later.');
				}
			}
		}
		// What the reader sees before it runs: the store's screenshot and name, checked by the
		// same moderated lookup that allows the run (asked once per page view).
		async function describe() {
			try {
				const { allowedTile } = await import('../tile-catalog.ts');
				const app = await allowedTile(target, new AbortController().signal);
				if (disposed) return;
				if (!app) {
					schedule?.want(key, false);
					return close('failed', 'This mini-app is not available.');
				}
				name = app.name;
				screenshot = app.screenshot;
			} catch {
				// The run reports it, if it gets that far.
			}
		}

		function watch() {
			const shown = visible && document.visibilityState === 'visible';
			clearTimeout(away);
			away = undefined;
			schedule?.seen(key, shown);
			if (shown || !run) return;
			// Scrolled away or in a hidden tab: closed after a while, and started again on return.
			// Chromium pauses a hidden tab's tile media; other browsers do not, so close sooner.
			away = setTimeout(() => close('idle'), !visible ? 30_000 : contained ? 30_000 : 3_000);
		}
		const observer = new IntersectionObserver(
			(entries) => {
				visible = entries[entries.length - 1].isIntersecting;
				if (visible && !screenshot && !name) void describe();
				watch();
			},
			{ rootMargin: '100px 0px' }
		);
		document.addEventListener('visibilitychange', watch);

		void import('./tile-schedule.ts').then(({ pageSchedule, stoppedTiles }) => {
			if (disposed) return;
			const held = !!memory && stoppedTiles.has(memory);
			contained = tileSupport().contained;
			schedule = pageSchedule();
			schedule.add(key, {
				start: () => void start(),
				evict: () => close('idle'),
				waiting: (on) => {
					if (on && !run && phase === 'idle') phase = 'waiting';
					else if (!on && phase === 'waiting') phase = 'idle';
				}
			});
			stop = () => {
				if (memory) stoppedTiles.set(memory, true);
				schedule?.want(key, false);
				close('stopped');
			};
			retry = () => {
				if (memory) stoppedTiles.set(memory, false);
				schedule?.want(key, true);
				if (!run) schedule?.force(key);
			};
			force = () => schedule?.force(key);
			if (held) phase = 'stopped';
			else schedule.want(key, true);
			observer.observe(root);
			if (now) schedule.force(key);
		});

		return () => {
			disposed = true;
			observer.disconnect();
			document.removeEventListener('visibilitychange', watch);
			run?.abort();
			clearTimeout(away);
			clearTimeout(again);
			schedule?.remove(key);
		};
	});
</script>

<div
	bind:this={root}
	class="webtile relative size-full overflow-hidden"
	data-webtile={phase}
	data-editing={editing || undefined}
>
	<div class="frame-box absolute inset-0 flex items-center justify-center" bind:this={box}></div>
	<div class="prompts" bind:this={prompts}></div>
	{#if phase !== 'running'}
		<div class="cover absolute inset-0 overflow-hidden">
			{#if screenshot}
				<img
					src={safeSrc(screenshot)}
					alt=""
					class="absolute inset-0 size-full scale-110 object-cover opacity-60 blur-xl"
					referrerpolicy="no-referrer"
				/>
				<img
					src={safeSrc(screenshot)}
					alt=""
					class="absolute inset-0 size-full object-contain"
					referrerpolicy="no-referrer"
				/>
			{:else}
				<div class="absolute inset-0 grid place-items-center opacity-40">
					<Icon img={Blocks} size={28} />
				</div>
			{/if}
			<div
				class="absolute inset-x-0 bottom-0 flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1 bg-gradient-to-t from-black/75 to-transparent p-3 pt-8 text-sm text-white"
			>
				{#if href && !editing}
					<a
						class="flex min-w-0 items-center gap-1 font-semibold hover:underline"
						{href}
						target="_blank"
						rel="noopener noreferrer"
					>
						<span class="truncate">{label}</span><Icon img={ArrowUpRight} size={14} />
					</a>
				{:else}
					<strong class="truncate">{label}</strong>
				{/if}
				{#if phase === 'loading'}
					<span role="status" class="text-xs opacity-80">Loading…</span>
				{:else if problem}
					<span class="w-full text-xs opacity-90">{problem}</span>
				{/if}
			</div>
			{#if phase === 'waiting' || phase === 'stopped' || (phase === 'failed' && retry && problem !== 'This browser can’t run WebTiles.' && problem !== 'This mini-app is not available.')}
				<button
					type="button"
					class="action absolute top-1/2 left-1/2 flex -translate-x-1/2 -translate-y-1/2 cursor-pointer items-center gap-1.5 rounded-full bg-black/70 px-4 py-2 text-sm text-white backdrop-blur-sm"
					onpointerdown={(event) => event.stopPropagation()}
					onclick={(event) => {
						event.stopPropagation();
						(phase === 'waiting' ? force : retry)?.();
					}}
				>
					<Icon img={phase === 'failed' ? RotateCcw : Play} size={14} />{phase === 'failed'
						? 'Try again'
						: 'Start'}
				</button>
			{/if}
		</div>
	{/if}
	{#if phase === 'running' || phase === 'loading'}
		<button
			type="button"
			aria-label="Stop WebTile"
			title="Stop"
			class="action stop absolute top-2 right-2 z-10 grid size-8 cursor-pointer place-items-center rounded-full bg-black/60 text-white"
			onpointerdown={(event) => event.stopPropagation()}
			onclick={(event) => {
				event.stopPropagation();
				stop?.();
			}}
		>
			<Icon img={X} size={16} />
		</button>
	{/if}
</div>

<style>
	.frame-box :global(iframe) {
		display: block;
		border: 0;
		flex: none;
		transform-origin: center;
		background: transparent;
	}
	/* In the editor the card takes every press (select, drag, resize) until it is selected. A
	   press on a selected card's tile picks it ("press to use"); a drag still moves the card. */
	.action {
		pointer-events: auto;
	}
	.webtile[data-editing] .action {
		pointer-events: none;
	}
	:global([data-node][aria-pressed='true']) .webtile[data-editing] .action,
	:global([data-node][aria-pressed='true']) .webtile[data-editing] :global(.tile-engage),
	:global([data-node][aria-pressed='true']) .webtile[data-editing] :global(.tile-enter),
	:global([data-node][aria-pressed='true']) .webtile[data-editing] :global(.tile-pick),
	:global([data-node][aria-pressed='true']) .webtile[data-editing] .prompts :global(*),
	:global([data-node][aria-pressed='true']) .webtile[data-editing] :global([data-engaged] iframe) {
		pointer-events: auto;
	}
	/* Over the tile's own corner controls only while the reader is at the tile. */
	.stop {
		opacity: 0;
		transition: opacity 120ms;
	}
	.webtile:focus-within .stop,
	.webtile:has(:global([data-engaged])) .stop,
	.webtile[data-webtile='loading'] .stop {
		opacity: 1;
	}
	@media (hover: hover) {
		.webtile:hover .stop {
			opacity: 1;
		}
	}
	@media (prefers-reduced-motion: reduce) {
		.stop {
			transition: none;
		}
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
