<script lang="ts">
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

{#if result}
	<TangledCard {url} data={result} activityView={look === 'tickets' ? 'tickets' : 'commits'} />
{:else}
	<div class="flex h-full flex-col items-center justify-center gap-2 p-3 text-center">
		<a
			href={safeHref(url)}
			class="line-clamp-2 text-sm font-medium wrap-anywhere"
			target="_blank"
			rel="noopener noreferrer"
		>
			{url.replace(/^https:\/\//, '')}
		</a>
		{#if result === null}<span class="text-xs opacity-70">Preview unavailable</span>
		{:else}<button
				disabled={editing || requested}
				class="rounded-full bg-current/10 px-3 py-2 text-sm"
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
