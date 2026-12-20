<script lang="ts">
	import { tick, untrack } from 'svelte';
	import { MediaQuery } from 'svelte/reactivity';
	import { Button, Icon, IconButton, Input, Label, Modal, Select } from '@atmo-dev/kit';
	import { Trash2 } from '@sketchyicons/svelte';
	import {
		gallerySources,
		feedNames,
		newFeed,
		validateFeed,
		type Feed,
		type FeedSource
	} from '../../page/feed.ts';
	import Sheet from './Sheet.svelte';
	import LivePreview from './LivePreview.svelte';
	import LiveAccount from './LiveAccount.svelte';
	import LiveEvents from './LiveEvents.svelte';
	import LivePublication from './LivePublication.svelte';
	import type { Publication } from '../publication-labels.ts';

	let {
		feed,
		creating,
		profile,
		binding,
		publications,
		owner,
		ownerDid,
		onsave,
		oncancel,
		anchor,
		section = false
	}: {
		feed: Feed;
		creating: boolean;
		profile?: string;
		binding?: 'card' | 'compact';
		publications?: () => Promise<Publication[]>;
		owner?: string;
		ownerDid?: string;
		anchor?: HTMLElement;
		section?: boolean;
		onsave: (next: Feed) => string | undefined;
		oncancel: () => void;
	} = $props();
	const id = $props.id();
	const phone = new MediaQuery('(width < 48rem)', false);
	const Dialog = $derived(anchor || phone.current ? Sheet : Modal);
	let rows = $state(untrack(() => structuredClone(feed.sources)));
	let presentation = $state(untrack(() => feed.presentation));
	const incompatible = $derived(presentation === 'gallery' && !gallerySources(rows));
	const sum = $derived(
		Math.min(
			50,
			rows.reduce((n, row) => n + row.count, 0)
		)
	);
	let cap = $state<number | undefined>(
		untrack(() => (feed.count === sum ? undefined : feed.count))
	);
	const used = $derived(rows.reduce((n, row) => n + 1 + (row.pins?.length ?? 0), 0));
	const count = $derived(cap ?? sum);
	const apps = { posts: 'Bluesky', events: 'Events', blog: 'Articles', rss: 'RSS' };
	const title = $derived(rows.length === 1 ? apps[rows[0].kind] : 'Sources');
	const control = 'min-h-10 py-2 pl-3 pr-8 text-sm';
	const kinds = Object.keys(feedNames) as FeedSource['kind'][];
	let error = $state('');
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
	function taken(kind: FeedSource['kind'], publication?: string) {
		return rows.some((s) => s.kind === kind && s.publication === publication);
	}
	async function add(kind: FeedSource['kind']) {
		const source = newFeed(kind).sources[0];
		if (kind === 'blog' && (!owner || taken('blog')))
			source.publication = available?.find((p) => !taken('blog', p.uri))?.uri ?? '';
		if (kind === 'posts') {
			if (!owner || rows.some((s) => s.kind === 'posts' && !s.authorDid)) source.authorDid = '';
			if (presentation === 'gallery') source.mediaOnly = true;
			if (presentation === 'headlines') presentation = 'stack';
		}
		rows.push(source);
		error = '';
		await tick();
		document
			.getElementById(`${id}-${rows.length - 1}`)
			?.querySelector<HTMLElement>('input,select')
			?.focus();
	}
	function submit(event: SubmitEvent) {
		event.preventDefault();
		const pending = (event.target as HTMLFormElement).querySelector<HTMLInputElement>(
			'[data-account-pending] input'
		);
		if (pending) {
			pending.focus();
			error = 'Choose an account from the results or press Use.';
			return;
		}
		try {
			if (rows.some((s) => s.authorDid === '')) {
				error = 'Choose an account.';
				return;
			}
			if (rows.some((s) => s.publication === '')) {
				error = 'Choose a publication.';
				return;
			}
			const next = validateFeed({ sources: $state.snapshot(rows), count, presentation });
			if (next.sources.some((s) => (s.pins?.length ?? 0) > Math.min(s.count, count))) {
				error = 'Raise the limit to include every pinned event.';
				return;
			}
			error = onsave(next) ?? '';
		} catch (cause) {
			error = cause instanceof Error ? cause.message : 'Check your sources.';
		}
	}
</script>

<Dialog
	bind:open={
		() => true,
		(open) => {
			if (!open) oncancel();
		}
	}
	{title}
	class={anchor ? 'md:w-80 md:p-4' : 'md:w-[min(56rem,94vw)] md:max-w-none'}
	{...anchor ? { anchor, align: 'start' as const } : phone.current ? { full: true } : {}}
>
	<form
		class="grid min-h-0 min-w-0 gap-4 max-md:flex-1 max-md:grid-rows-[1fr_auto] [&_:is(input,select,button,summary)]:scroll-mb-20"
		onsubmit={submit}
		oninput={() => (error = '')}
	>
		<div
			class={[
				'grid min-h-0 min-w-0 content-start items-start gap-4 max-md:overflow-y-auto max-md:pb-3',
				!anchor && 'md:grid-cols-[minmax(0,0.9fr)_minmax(0,1.3fr)] md:gap-6'
			]}
		>
			<div class="grid min-w-0 content-start gap-3">
				{#each rows as source, i (source)}
					<div
						id="{id}-{i}"
						class="border-base-200 dark:border-base-700 grid min-w-0 gap-2 not-first:border-t not-first:pt-4"
					>
						{#if rows.length > 1}
							<div class="flex items-center justify-between gap-2">
								<h3 class="font-medium">{apps[source.kind]}</h3>
								<IconButton
									type="button"
									label="Remove source {i + 1}"
									class="size-10 shrink-0"
									onclick={() => {
										rows.splice(i, 1);
										error = '';
									}}
								>
									<Icon img={Trash2} size={16} />
								</IconButton>
							</div>
						{/if}
						{#if source.kind === 'blog'}
							<LivePublication
								prefillSingle
								{owner}
								{ownerDid}
								value={source.publication}
								onchange={(uri) => (source.publication = uri)}
								index={i}
								{available}
								taken={(uri) => taken('blog', uri)}
							/>
							{#if loading}<p role="status" class="text-base-500 text-xs">Loading publications…</p>
							{:else if failed}<Button type="button" size="sm" variant="ghost" onclick={load}>
									Retry loading publications
								</Button>{/if}
						{:else if source.kind === 'rss'}
							<Label for="{id}-rss-{i}">RSS feed URL</Label>
							<Input
								id="{id}-rss-{i}"
								placeholder="https://example.com/feed.xml"
								autocomplete="off"
								autocapitalize="off"
								inputmode="url"
								value={source.url ?? ''}
								oninput={(e) => (source.url = e.currentTarget.value)}
							/>
						{:else if source.kind === 'posts'}
							<LiveAccount
								{owner}
								profile={i === 0 ? profile : undefined}
								did={source.authorDid}
								onchoose={(did) => (source.authorDid = did)}
							/>
						{:else}
							<LiveEvents
								owner={ownerDid}
								pins={source.pins}
								canAdd={used < 8}
								onchange={(pins) => (source.pins = pins)}
							/>
						{/if}
						<div class="flex items-center justify-between gap-2">
							{#if source.kind === 'posts'}
								<div role="group" aria-label="Posts to include" class="flex min-w-0 gap-1">
									{#each ['Posts', 'Media'] as label, index (label)}<Button
											type="button"
											size="sm"
											variant="ghost"
											title={index ? 'Posts with media' : 'Posts without replies'}
											aria-pressed={!!source.mediaOnly === !!index}
											class="aria-pressed:bg-base-200 dark:aria-pressed:bg-base-700 px-2 text-xs"
											onclick={() => (source.mediaOnly = !!index)}
										>
											{label}
										</Button>{/each}
								</div>
							{:else if source.kind === 'events' && rows.length === 1}
								<Select
									aria-label="Event order"
									class={control}
									wrapperClass="min-w-0 flex-1"
									value={source.soonest ? 'soonest' : 'newest'}
									onchange={(e) => (source.soonest = e.currentTarget.value === 'soonest')}
								>
									<option value="soonest">Soonest first</option><option value="newest">
										Latest start first
									</option>
								</Select>
							{:else}<Label for="{id}-count-{i}">Show</Label>{/if}
							<Select
								id="{id}-count-{i}"
								aria-label="Limit for source {i + 1}"
								class={control}
								value={String(source.count)}
								onchange={(e) => {
									source.count = Number(e.currentTarget.value);
									if (rows.length === 1) cap = undefined;
								}}
							>
								{#each Array.from({ length: 20 }, (_, i) => i + 1) as n (n)}<option
										value={String(n)}
									>
										{n === 1
											? source.kind === 'events'
												? '1 event'
												: 'Latest only'
											: `${n} items`}
									</option>{/each}
							</Select>
						</div>
					</div>
				{/each}
				{#if used < 8}
					<details class="min-w-0 text-sm">
						<summary class="cursor-pointer py-1 font-medium">More sources</summary>
						<div class="flex flex-wrap gap-2 pt-2">
							{#each kinds.filter((k) => k !== 'events' || (ownerDid && !taken('events'))) as kind (kind)}
								<Button type="button" size="sm" variant="secondary" onclick={() => add(kind)}>
									{kind === 'blog' && rows.some((s) => s.kind === 'blog')
										? 'Add publication'
										: kind === 'rss' && rows.some((s) => s.kind === 'rss')
											? 'Add RSS'
											: apps[kind]}
								</Button>
							{/each}
						</div>
					</details>
				{/if}
				{#if rows.length > 1 || cap !== undefined}
					<div class="flex items-center justify-between gap-2">
						<Label for="{id}-total">Total limit</Label>
						<Select
							id="{id}-total"
							class={control}
							value={String(count)}
							onchange={(e) => {
								const n = Number(e.currentTarget.value);
								cap = n === sum ? undefined : n;
							}}
						>
							{#each Array.from({ length: Math.max(sum, count) }, (_, i) => i + 1) as n (n)}<option
									value={String(n)}
								>
									{n}
								</option>{/each}
						</Select>
					</div>
				{/if}
				{#if rows.length > 1}<p class="text-base-600 dark:text-base-400 text-sm">
						Newest first, without duplicates.
					</p>{/if}
			</div>
			{#if !anchor}<LivePreview
					{binding}
					feed={{ sources: rows, count, presentation: incompatible ? 'grid' : presentation }}
					owner={ownerDid}
					onchange={(value) => (presentation = value)}
				/>{/if}
		</div>
		<div
			class={anchor
				? 'grid gap-2'
				: 'bg-base-50 dark:bg-base-925 border-base-200 dark:border-base-800 sticky bottom-0 -mx-5 grid gap-2 border-t px-5 pt-3 pb-5 md:-bottom-7 md:-mx-7 md:-mb-7 md:px-7'}
		>
			{#if incompatible}<p role="status" class="text-sm">
					Gallery only shows photos. Saving these sources will switch the layout to Grid.
				</p>{/if}
			{#if error}<p role="alert" class="text-sm wrap-anywhere text-red-600 dark:text-red-400">
					{error}
				</p>{/if}
			<div class="flex justify-end gap-2">
				<Button type="button" variant="ghost" onclick={oncancel}>Cancel</Button><Button
					type="submit"
				>
					{creating ? (section ? 'Add section' : 'Add') : 'Save changes'}
				</Button>
			</div>
		</div>
	</form>
</Dialog>
