<script lang="ts">
	import { platformSvg } from '../../platforms.ts';
	import { getPageHost } from '../../context.ts';
	import { type TangledData } from './adapter.ts';
	import { safeHref } from '../../safe.ts';
	import TangledCard from './TangledCard.svelte';
	let { url, look, editing }: { url: string; look: string; editing?: boolean } = $props();
	const host = getPageHost();
	let requested = $state(false);
	let result = $state.raw<TangledData | null>();
	$effect(() => {
		if (!requested || editing) return;
		const controller = new AbortController();
		const mode = look === 'tangled' ? 'repos' : 'activity';
		result = undefined;
		void (host.tangled?.(url, mode, controller.signal) ?? Promise.resolve(null))
			.catch(() => null)
			.then((value) => {
				if (!controller.signal.aborted) result = value;
			});
		return () => controller.abort();
	});
</script>

{#if editing}
	<div class="flex h-full flex-col items-center justify-center gap-1 p-2 text-center">
		<span class="size-6 shrink-0 [&_path]:fill-current" aria-hidden="true">
			{@html platformSvg('tangled')}
		</span>
		<strong class="line-clamp-2 text-sm wrap-anywhere">
			{url.replace(/^https:\/\/tangled\.(org|sh)\//i, '')}
		</strong>
		<span class="text-xs opacity-80">
			{look === 'tickets' ? 'Issues & PRs' : look === 'commits' ? 'Monthly commits' : 'Tangled'}
		</span>
	</div>
{:else if result}
	<TangledCard {url} data={result} activityView={look === 'tickets' ? 'tickets' : 'commits'} />
{:else}
	<div class="gate flex h-full flex-col items-center justify-center gap-2 p-2 text-center">
		<span class="size-5 shrink-0 [&_path]:fill-current" aria-hidden="true">
			{@html platformSvg('tangled')}
		</span>
		<a
			href={safeHref(url)}
			aria-label="Open {url} on Tangled"
			class="line-clamp-2 min-h-6 text-sm font-medium wrap-anywhere hover:underline focus-visible:underline"
			target="_blank"
			rel="noopener noreferrer"
		>
			{url.replace(/^https:\/\//i, '')}
		</a>
		{#if result === null}<span class="text-xs opacity-70">Preview unavailable</span>
		{:else}<button
				type="button"
				disabled={requested}
				class="min-h-6 cursor-pointer rounded-full bg-current/10 px-3 py-1.5 text-sm hover:bg-current/15 focus-visible:outline-2 disabled:cursor-wait"
				onclick={() => (requested = true)}
			>
				{requested
					? 'Loading…'
					: look === 'tickets'
						? 'Load issues & PRs'
						: look === 'commits'
							? 'Load monthly commits'
							: 'Load Tangled'}
			</button>{/if}
	</div>
{/if}

<style>
	.gate {
		container: gate / size;
	}
	@container gate (height < 7rem) {
		.gate [aria-hidden] {
			display: none;
		}
		.gate a {
			-webkit-line-clamp: 1;
			line-clamp: 1;
		}
		.gate button {
			font-size: 0.75rem;
			padding: 0.125rem 0.5rem;
		}
	}
</style>
