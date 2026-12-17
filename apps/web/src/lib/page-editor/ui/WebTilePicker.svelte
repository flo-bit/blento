<script lang="ts">
	import { onDestroy } from 'svelte';
	import { Button, Icon, Input } from '@atmo-dev/kit';
	import { ArrowLeft, ArrowUpRight, Blocks, Search } from '@sketchyicons/svelte';
	import {
		browseTiles,
		sharedCategories,
		type App,
		type Listing
	} from '../../atmo/tile-catalog.ts';
	import { tileAddress, tileUrl } from '../../page/webtile.ts';
	import { safeHref } from '../../page/safe.ts';
	import WebTile from '../../atmo/view/WebTile.svelte';
	let {
		current = '',
		choose
	}: {
		/** The AT URI of the tile being replaced, if any. */
		current?: string;
		choose: (settings: { uri: string; title?: string }) => void;
	} = $props();
	const LISTS: { id: Listing; label: string }[] = [
		{ id: 'listTrending', label: 'Trending' },
		{ id: 'listPopular', label: 'Popular' },
		{ id: 'listNew', label: 'New' }
	];
	let list = $state<Listing>('listTrending');
	let category = $state('');
	let query = $state('');
	let searched = $state('');
	let apps = $state.raw<App[]>([]);
	let categories = $state.raw<string[]>([]);
	let cursor = $state<string>();
	let busy = $state(false);
	let error = $state('');
	let trying = $state.raw<App>();
	let request: AbortController | undefined;
	const address = $derived(tileAddress(query));
	const linkish = $derived(!address && /[:/]/.test(query));
	const currentPointer = $derived(current ? tileAddress(current) : null);

	async function load(more = false) {
		request?.abort();
		request = new AbortController();
		const { signal } = request;
		busy = true;
		error = '';
		// A new list, category or search starts empty: never the last one's results or cursor.
		if (!more) {
			apps = [];
			cursor = undefined;
		}
		try {
			const page = await browseTiles(
				{
					list,
					q: searched,
					category: category || undefined,
					cursor: more ? cursor : undefined
				},
				signal
			);
			if (signal.aborted) return;
			apps = more
				? [...apps, ...page.apps.filter((a) => !apps.some((b) => b.pointer.uri === a.pointer.uri))]
				: page.apps;
			cursor = page.cursor;
			// Categories come from what the store lists, before one is chosen.
			if (!category && !searched && !more) categories = sharedCategories(page.apps);
		} catch {
			if (!signal.aborted) error = 'Could not reach atmo apps. You can still paste a tile link.';
		} finally {
			if (!signal.aborted) busy = false;
		}
	}
	$effect(() => {
		void list;
		void category;
		void searched;
		void load();
	});
	onDestroy(() => request?.abort());

	function submit(event: SubmitEvent) {
		event.preventDefault();
		if (address) return choose({ uri: address.uri });
		if (linkish) {
			error = 'Paste an apps.atmo.tools link or a tile AT URI.';
			return;
		}
		const text = query.trim();
		// The same search again is a retry (after a failure, say), not a no-op.
		if (text === searched) void load();
		else searched = text;
	}
	function pick(app: App) {
		// Not pinned to this revision: the tile follows the author's updates, each one checked
		// by the store before it runs.
		choose({ uri: app.pointer.uri, title: app.name });
	}
</script>

{#if trying}
	{@const app = trying}
	<div class="grid min-w-0 gap-3">
		<div class="flex min-w-0 items-center gap-2">
			<Button
				variant="ghost"
				size="sm"
				class="shrink-0 gap-1 px-2"
				onclick={() => (trying = undefined)}
			>
				<Icon img={ArrowLeft} size={16} />Back
			</Button>
			<div class="grid min-w-0 flex-1">
				<strong class="truncate">{app.name}</strong>
				<span class="text-base-600 dark:text-base-400 truncate text-xs">{app.author}</span>
			</div>
		</div>
		<div
			class="bg-base-200 dark:bg-base-800 relative h-[min(26rem,52dvh)] overflow-hidden rounded-xl"
		>
			<WebTile pointer={app.pointer} title={app.name} trial />
		</div>
		{#if app.description}<p class="text-base-700 dark:text-base-300 line-clamp-3 text-sm">
				{app.description}
			</p>{/if}
		<div class="flex flex-wrap items-center justify-end gap-2">
			<a
				class="text-base-600 dark:text-base-400 mr-auto flex items-center gap-1 text-sm hover:underline"
				href={safeHref(tileUrl(app.pointer))}
				target="_blank"
				rel="noopener noreferrer"
			>
				Open on atmo apps<Icon img={ArrowUpRight} size={14} />
			</a>
			<Button onclick={() => pick(app)}>
				{currentPointer?.uri === app.pointer.uri
					? 'Keep this WebTile'
					: current
						? 'Replace WebTile'
						: 'Add WebTile'}
			</Button>
		</div>
	</div>
{:else}
	<div class="grid min-w-0 gap-3">
		<form class="flex min-w-0 gap-2" onsubmit={submit}>
			<Input
				class="min-w-0 flex-1"
				aria-label="Find a WebTile"
				data-autofocus
				placeholder="Search or paste a tile link"
				autocomplete="off"
				autocapitalize="off"
				bind:value={query}
				oninput={() => {
					error = '';
					if (!query.trim() && searched) searched = '';
				}}
			/>
			<Button type="submit" class="shrink-0" aria-label={address ? undefined : 'Search atmo apps'}>
				{#if address}{current ? 'Replace WebTile' : 'Add WebTile'}{:else}<Icon
						img={Search}
						size={16}
					/>{/if}
			</Button>
		</form>
		{#if error}<p role="alert" class="text-sm">{error}</p>{/if}
		{#if !searched}
			<div class="flex min-w-0 flex-wrap gap-1.5" role="group" aria-label="Browse">
				{#each LISTS as entry (entry.id)}
					<button
						type="button"
						class="chip"
						aria-pressed={list === entry.id && !category}
						onclick={() => {
							list = entry.id;
							category = '';
						}}
					>
						{entry.label}
					</button>
				{/each}
				{#each categories as name (name)}
					<button
						type="button"
						class="chip capitalize"
						aria-pressed={category === name}
						onclick={() => (category = category === name ? '' : name)}
					>
						{name}
					</button>
				{/each}
			</div>
		{:else}
			<p class="text-base-600 dark:text-base-400 truncate text-sm">
				Results for “{searched}”
			</p>
		{/if}
		<div class="grid grid-cols-2 gap-3 sm:grid-cols-3" aria-busy={busy}>
			{#each apps as app (app.pointer.uri)}
				<button
					type="button"
					class="group hover:bg-base-200/60 dark:hover:bg-base-800/60 grid min-w-0 cursor-pointer content-start gap-1.5 rounded-xl p-1.5 text-left"
					aria-label={`Try ${app.name} by ${app.author}`}
					onclick={() => (trying = app)}
				>
					<span
						class="bg-base-200 dark:bg-base-800 relative grid aspect-[4/3] place-items-center overflow-hidden rounded-lg"
					>
						{#if app.screenshot || app.icon}
							<img
								src={app.screenshot ?? app.icon}
								alt=""
								loading="lazy"
								referrerpolicy="no-referrer"
								class={app.screenshot ? 'size-full object-cover' : 'size-14 rounded-xl'}
							/>
						{:else}<Icon img={Blocks} size={24} />{/if}
						{#if currentPointer?.uri === app.pointer.uri}<span
								class="bg-accent-600 absolute top-1.5 left-1.5 rounded-full px-2 py-0.5 text-xs text-white"
							>
								Current
							</span>{/if}
					</span>
					<span class="grid min-w-0 px-0.5">
						<strong class="truncate text-sm">{app.name}</strong>
						<span class="text-base-600 dark:text-base-400 truncate text-xs">{app.author}</span>
					</span>
				</button>
			{:else}
				{#if busy}
					{#each { length: 6 } as _, i (i)}
						<span class="grid gap-1.5 p-1.5" aria-hidden="true">
							<span class="bg-base-200 dark:bg-base-800 aspect-[4/3] animate-pulse rounded-lg"
							></span>
							<span class="bg-base-200 dark:bg-base-800 h-3 w-2/3 rounded"></span>
						</span>
					{/each}
				{:else if !error && !cursor}
					<p class="text-base-600 dark:text-base-400 col-span-full py-6 text-center text-sm">
						No WebTiles found.
					</p>
				{/if}
			{/each}
		</div>
		{#if cursor}
			<Button variant="secondary" disabled={busy} onclick={() => load(true)}>
				{busy ? 'Loading…' : 'More'}
			</Button>
		{/if}
	</div>
{/if}

<style>
	.chip {
		cursor: pointer;
		border-radius: 999px;
		border: 1px solid color-mix(in srgb, currentColor 18%, transparent);
		padding: 0.25rem 0.75rem;
		font-size: 0.8125rem;
	}
	.chip[aria-pressed='true'] {
		border-color: var(--color-accent-500);
		background: color-mix(in srgb, var(--color-accent-500) 14%, transparent);
	}
	.chip:focus-visible {
		outline: 2px solid var(--color-accent-500);
		outline-offset: 2px;
	}
</style>
