<script lang="ts">
	import { tick } from 'svelte';
	import { SvelteURL } from 'svelte/reactivity';
	import { isCanonicalResourceUri, parseCanonicalResourceUri } from '@atcute/lexicons/syntax';
	import { Button, Icon, IconButton, Input, Label, Select } from '@atmo-dev/kit';
	import { Plus, Trash2 } from '@sketchyicons/svelte';
	import type { Feed, FeedSource } from '../../page/feed.ts';

	type Publication = { uri: string; name: string };
	let {
		feed,
		publications,
		onchange
	}: {
		feed: Feed;
		publications?: () => Promise<Publication[]>;
		onchange: (next: Feed) => void;
	} = $props();
	const id = $props.id();
	const names = { posts: 'Bluesky posts', blog: 'Blog posts', events: 'Events', rss: 'RSS' };
	const counts = [1, 3, 5, 10, 20];
	const control = 'min-h-10 py-2 pl-2 pr-8 text-sm';
	let draft = $state<{ index: number; source: FeedSource }>();
	let error = $state('');
	let rows = $derived.by(() => {
		const sources = [...feed.sources];
		if (draft) sources[draft.index] = draft.source;
		return sources;
	});
	let available = $state<Publication[]>();
	let loading = $state(false);
	let failed = $state(false);
	async function load() {
		if (!publications || loading) return;
		loading = true;
		failed = false;
		try {
			available = await publications();
		} catch {
			failed = true;
		} finally {
			loading = false;
		}
	}
	$effect(() => {
		if (!available && !failed && rows.some((row) => row.kind === 'blog')) void load();
	});

	function duplicate(index: number, source: FeedSource) {
		return feed.sources.some(
			(item, i) =>
				i !== index &&
				item.kind === source.kind &&
				item.publication === source.publication &&
				item.url === source.url
		);
	}
	function total(sources: FeedSource[]) {
		return Math.min(
			50,
			sources.reduce((sum, source) => sum + source.count, 0)
		);
	}
	const limits = $derived(
		[...new Set([...counts, 30, 40, total(feed.sources), feed.count])]
			.filter((n) => n <= total(feed.sources) || n === feed.count)
			.sort((a, b) => a - b)
	);
	function cancel() {
		draft = undefined;
		error = '';
	}
	function commit(sources: FeedSource[]) {
		// Follow the sum unless the author explicitly limited the combined list.
		const limit = total(sources);
		const capped = sources.length > 1 && feed.count < total(feed.sources);
		onchange({ sources, count: capped ? Math.min(feed.count, limit) : limit });
		cancel();
	}
	function change(index: number, source: FeedSource, pending = false) {
		error = '';
		if (draft || pending) {
			draft = { index, source };
		} else {
			const sources = [...feed.sources];
			sources[index] = source;
			commit(sources);
		}
	}
	function choose(index: number, kind: FeedSource['kind']) {
		const source: FeedSource = { kind, count: rows[index].count };
		if (kind === 'blog' && duplicate(index, source)) source.publication = '';
		change(index, source, kind === 'rss' || source.publication === '');
	}
	async function add() {
		const index = feed.sources.length;
		const kind =
			(['events', 'posts', 'blog', 'rss'] as const).find(
				(kind) => !duplicate(index, { kind, count: 5 })
			) ?? 'rss';
		change(index, { kind, count: 5 }, true);
		await tick();
		document.getElementById(`${id}-source-${index}`)?.focus();
	}
	function apply() {
		if (!draft) return;
		const { index } = draft;
		const source = { ...draft.source };
		if (source.kind === 'rss') {
			const raw = source.url?.trim() ?? '';
			const url = URL.canParse(raw) ? new SvelteURL(raw) : null;
			if (
				!url ||
				!/^https?:\/\/[^/]/i.test(raw) ||
				url.username ||
				url.password ||
				url.href.length > 2048
			) {
				error = 'Enter a feed URL starting with https:// or http://.';
				return;
			}
			url.hash = '';
			source.url = url.href;
		}
		if (source.kind === 'blog' && source.publication !== undefined) {
			const uri = source.publication.trim();
			if (
				!isCanonicalResourceUri(uri) ||
				parseCanonicalResourceUri(uri).collection !== 'site.standard.publication'
			) {
				error = 'Use at://did:…/site.standard.publication/…';
				return;
			}
			source.publication = uri;
		}
		if (duplicate(index, source)) {
			error = 'This source is already in the feed.';
			return;
		}
		const sources = [...feed.sources];
		sources[index] = source;
		commit(sources);
	}
</script>

<div class="grid min-w-0 gap-3">
	{#each rows as source, i (i)}
		{@const editing = draft?.index === i}
		{@const locked = !!draft && !editing}
		{@const custom =
			source.publication !== undefined && !available?.some((p) => p.uri === source.publication)}
		<div class="grid min-w-0 gap-2">
			<div class="flex min-w-0 items-end gap-1.5">
				<div class="grid min-w-0 flex-1 gap-1">
					{#if !i}<Label for="{id}-source-{i}">Shows</Label>{/if}
					<Select
						id="{id}-source-{i}"
						aria-label={i ? `Source ${i + 1}` : undefined}
						disabled={locked}
						class={control}
						wrapperClass="min-w-0"
						value={source.kind}
						onchange={(e) => choose(i, e.currentTarget.value as FeedSource['kind'])}
					>
						{#each Object.entries(names) as [kind, name] (kind)}
							<option
								value={kind}
								disabled={(kind === 'posts' || kind === 'events') &&
									duplicate(i, { kind, count: 5 })}
							>
								{name}
							</option>
						{/each}
					</Select>
				</div>
				<div class="grid w-16 gap-1">
					{#if !i}<Label for="{id}-count-{i}">Limit</Label>{/if}
					<Select
						id="{id}-count-{i}"
						aria-label={i ? `Limit for source ${i + 1}` : undefined}
						class={control}
						disabled={locked}
						value={String(source.count)}
						onchange={(e) => change(i, { ...source, count: Number(e.currentTarget.value) })}
					>
						{#each counts.includes(source.count) ? counts : [...counts, source.count].sort((a, b) => a - b) as count (count)}<option
								value={String(count)}
							>
								{count}
							</option>{/each}
					</Select>
				</div>
				{#if feed.sources.length > 1 && !editing}
					<IconButton
						label="Remove source {i + 1}"
						class="size-10 shrink-0"
						disabled={locked}
						onclick={() => commit(feed.sources.filter((_, n) => n !== i))}
					>
						<Icon img={Trash2} size={16} />
					</IconButton>
				{/if}
			</div>
			{#if source.kind === 'blog'}
				<Select
					aria-label="Publication {i + 1}"
					class={control}
					wrapperClass="min-w-0"
					disabled={locked}
					value={custom ? 'other' : (source.publication ?? '')}
					onchange={(e) => {
						const value = e.currentTarget.value;
						change(
							i,
							{ ...source, publication: value === 'other' ? '' : value || undefined },
							value === 'other'
						);
					}}
				>
					<option value="" disabled={duplicate(i, { kind: 'blog', count: 5 })}>
						All my blog posts
					</option>
					{#each available ?? [] as pub (pub.uri)}
						<option
							value={pub.uri}
							disabled={duplicate(i, { kind: 'blog', publication: pub.uri, count: 5 })}
						>
							{pub.name || pub.uri}
						</option>
					{/each}
					<option value="other">Other publication…</option>
				</Select>
				{#if loading}<p role="status" class="text-base-500 text-xs">Loading publications…</p>
				{:else if failed}<Button size="sm" variant="ghost" onclick={load}>
						Retry loading publications
					</Button>{/if}
			{/if}
			{#if source.kind === 'rss' || custom}
				{@const rss = source.kind === 'rss'}
				<Input
					aria-label={rss ? 'RSS feed URL' : 'Publication URI'}
					autocomplete="off"
					autocapitalize="off"
					inputmode="url"
					placeholder={rss
						? 'https://example.com/feed.xml'
						: 'at://did:…/site.standard.publication/…'}
					value={rss ? (source.url ?? '') : source.publication}
					aria-invalid={editing && !!error}
					oninput={(e) =>
						change(i, { ...source, [rss ? 'url' : 'publication']: e.currentTarget.value }, true)}
					onkeydown={(e) => {
						if (editing && e.key === 'Enter' && !e.isComposing) {
							e.preventDefault();
							apply();
						}
					}}
					disabled={locked}
				/>
			{/if}
			{#if editing}
				{#if error}<p role="alert" class="text-sm wrap-anywhere text-red-600 dark:text-red-400">
						{error}
					</p>{/if}
				<div class="flex justify-end gap-2">
					<Button variant="ghost" size="sm" onclick={cancel}>Cancel</Button><Button
						size="sm"
						onclick={apply}
					>
						{i === feed.sources.length ? 'Add' : 'Apply'}
					</Button>
				</div>
			{/if}
		</div>
	{/each}
	{#if !draft && rows.length < 8}
		<Button size="sm" variant="secondary" class="gap-1.5" onclick={add}>
			<Icon img={Plus} size={16} />Add source
		</Button>
	{/if}
	<div class="flex items-center justify-between gap-2">
		<span class="text-base-600 dark:text-base-400 text-sm">Newest first</span>
		{#if feed.sources.length > 1}
			<Select
				aria-label="Total limit"
				class={control}
				disabled={!!draft}
				value={String(feed.count)}
				onchange={(e) => onchange({ ...feed, count: Number(e.currentTarget.value) })}
			>
				{#each limits as n (n)}<option value={String(n)}>{n} total</option>{/each}
			</Select>
		{/if}
	</div>
</div>
