<script lang="ts">
	import { onDestroy } from 'svelte';
	import { Button, Input, Icon } from '@atmo-dev/kit';
	import { Blocks } from '@sketchyicons/svelte';
	import { searchTiles, type App } from '../../atmo/tile-catalog.ts';
	import { tileAddress } from '../../page/webtile.ts';
	let {
		current = '',
		choose
	}: { current?: string; choose: (settings: { uri: string; title?: string }) => void } = $props();
	let query = $state('');
	let results = $state.raw<App[]>();
	let error = $state('');
	let busy = $state(false);
	let request: AbortController | undefined;
	const address = $derived(tileAddress(query));
	function clear() {
		request?.abort();
		busy = false;
		error = '';
		results = undefined;
	}
	onDestroy(() => request?.abort());
	async function submit(e: SubmitEvent) {
		e.preventDefault();
		clear();
		if (address) return choose({ uri: address.uri });
		if (/[:/]/.test(query)) {
			error = 'Paste an apps.atmo.tools link or a tile AT URI.';
			return;
		}
		request = new AbortController();
		const { signal } = request;
		busy = true;
		try {
			const apps = await searchTiles(query, signal);
			if (!signal.aborted) results = apps;
		} catch {
			if (!signal.aborted) error = 'Could not reach atmo apps. You can still paste a tile link.';
		} finally {
			if (!signal.aborted) busy = false;
		}
	}
</script>

<form class="grid min-w-0 gap-3" onsubmit={submit}>
	{#if current}<p class="truncate text-xs opacity-70" title={current}>{current}</p>{/if}
	<Input
		aria-label="Find a WebTile"
		data-autofocus
		placeholder="Search or paste a tile link"
		autocomplete="off"
		autocapitalize="off"
		bind:value={query}
		oninput={clear}
	/>
	<Button type="submit" disabled={busy}>
		{busy
			? 'Searching…'
			: address
				? current
					? 'Replace WebTile'
					: 'Add WebTile'
				: query.trim()
					? 'Search atmo apps'
					: 'Browse atmo apps'}
	</Button>
	{#if error}<p role="alert" class="text-sm">{error}</p>{/if}
	{#if results}
		<div class="grid max-h-64 overflow-y-auto">
			{#each results as app (app.pointer.uri)}
				<button
					class="hover:bg-base-100 dark:hover:bg-base-800 flex min-w-0 cursor-pointer items-center gap-3 rounded-lg p-2 text-left"
					type="button"
					onclick={() => choose({ uri: app.pointer.uri, title: app.name })}
				>
					<Icon img={Blocks} size={20} /><span class="grid min-w-0">
						<strong class="truncate text-sm">{app.name}</strong><span
							class="truncate text-xs opacity-70"
						>
							{app.author}
						</span>
					</span>
				</button>
			{:else}<span class="text-sm">No WebTiles found.</span>{/each}
		</div>
	{/if}
	<p class="text-xs opacity-70">Loads automatically in Preview and on your site.</p>
</form>
