<script lang="ts">
	import { Button, Icon, IconButton, Input, Select } from '@atmo-dev/kit';
	import { ChevronLeft, Minus, Plus, Trash2 } from '@sketchyicons/svelte';
	import { onDestroy, untrack } from 'svelte';
	import { layoutsFor, readFeed, type Feed, type FeedSource } from '../../page/feed.ts';
	import type { EditorState } from '../editor.svelte.ts';
	import {
		integrationEntries,
		type IntegrationChoice,
		type IntegrationTarget
	} from '../integrations.ts';
	import {
		sameSource,
		shownCount,
		sourceLimit,
		withAdded,
		withCount,
		withoutSource,
		withSource,
		withTotal
	} from '../feed-edit.ts';
	import { appNames, sourceLabel } from '../source-labels.ts';
	import { rememberPublications, sourceNames } from '../source-names.svelte.ts';
	import type { Publication } from '../publication-labels.ts';
	import Integration from './Integration.svelte';
	import LayoutPicker from './LayoutPicker.svelte';
	import LiveAccount from './LiveAccount.svelte';
	import LiveEvents from './LiveEvents.svelte';
	import LivePublication from './LivePublication.svelte';
	import SourceLogo from './SourceLogo.svelte';

	// Edits a connected list where it is. Every valid choice changes the page at once, as one
	// Undo step; lookups and typed values change nothing until a replacement is chosen.
	let {
		ed,
		id,
		layout = false,
		onclose
	}: { ed: EditorState; id: string; layout?: boolean; onclose: () => void } = $props();
	const node = $derived(ed.find(id)?.node);
	const feed = $derived(node && (readFeed(node) ?? ed.cardFeed(node)));
	const ownerDid = $derived(ed.publications ? ed.did : undefined);
	const owner = $derived(ownerDid ? (ed.ownerHandle ?? 'My account') : undefined);
	const known = $derived(
		feed ? sourceNames(feed.sources, ed.ownerHandle, ownerDid, ed.publications) : {}
	);
	let error = $state('');
	let changing = $state.raw<{ index: number; source: FeedSource }>();
	let adding = $state<string>();
	let rss = $state('');
	let pins = $state.raw<string[]>();
	let available = $state.raw<Publication[]>();
	// Gone (deleted, or undone to before it existed): nothing left to edit.
	$effect(() => {
		if (!feed) onclose();
	});
	$effect(() => {
		const load = ed.publications;
		if (!load || !feed?.sources.some((s) => s.kind === 'blog') || available) return;
		void load()
			.then((list) => {
				available = list;
				rememberPublications(list);
			})
			.catch(() => {});
	});

	function apply(make: (current: Feed) => Feed, key?: string) {
		const current = untrack(() => feed);
		const target = untrack(() => node);
		if (!current || !target) return false;
		let next: Feed;
		try {
			next = make(current);
		} catch (cause) {
			error = cause instanceof Error ? cause.message : 'Check this source.';
			return false;
		}
		const message = ed.editFeed(target, next, key);
		error = message ?? '';
		if (!message && current.presentation === 'gallery' && next.presentation !== 'gallery')
			ed.say('Gallery only shows photos, so this now uses Grid.');
		return !message;
	}
	/** A lookup's result applies only to the edit session it started in, and only while that
	 * session is still open: Back, closing or changing another source ends it. */
	let closed = false;
	onDestroy(() => (closed = true));
	function replace(started: typeof changing, patch: Partial<FeedSource>) {
		if (closed || !started || changing !== started) return;
		const ok = apply((current) => {
			if (!sameSource(current.sources[started.index], started.source))
				throw new Error('This changed meanwhile. Open it again.');
			return withSource(current, started.index, patch);
		});
		if (ok) changing = undefined;
	}
	const target = $derived<IntegrationTarget>({
		kind: 'standalone',
		accepts: () => false,
		feeds: true,
		hasOwner: !!ownerDid && !feed?.sources.some((s) => s.kind === 'events')
	});
	const apps = $derived(integrationEntries(target));
	const kindOf = { bluesky: 'posts', articles: 'blog', events: 'events', rss: 'rss' } as const;
	function added(choice: IntegrationChoice) {
		if (choice.kind !== 'feed') return;
		const source = choice.feed.sources[0];
		if (apply((current) => withAdded(current, source))) adding = undefined;
	}
	const stepper =
		'grid size-8 shrink-0 cursor-pointer place-items-center rounded-full hover:bg-current/10 disabled:cursor-default disabled:opacity-30 focus-visible:outline-accent-500 focus-visible:outline-2';
</script>

{#snippet count(label: string, value: number, max: number, set: (n: number) => void)}
	<div class="flex shrink-0 items-center gap-0.5" role="group" aria-label={label}>
		<button
			type="button"
			class={stepper}
			aria-label="Show fewer"
			disabled={value <= 1}
			onclick={() => set(value - 1)}
		>
			<Icon img={Minus} size={14} />
		</button>
		<output class="min-w-6 text-center text-sm tabular-nums" aria-live="polite">{value}</output>
		<button
			type="button"
			class={stepper}
			aria-label="Show more"
			disabled={value >= max}
			onclick={() => set(value + 1)}
		>
			<Icon img={Plus} size={14} />
		</button>
	</div>
{/snippet}

{#snippet back(label: string, close: () => void)}
	<div class="flex items-center gap-1">
		<IconButton type="button" size="sm" label="Back" onclick={close}>
			<Icon img={ChevronLeft} size={16} />
		</IconButton>
		<h3 class="truncate text-sm font-medium">{label}</h3>
	</div>
{/snippet}

<div class="grid min-w-0 gap-3 text-sm" data-source-editor>
	{#if !feed}
		<p role="status">This content changed.</p>
	{:else if adding && adding !== 'apps'}
		{@render back(apps.find((app) => app.id === adding)?.name ?? 'Add another source', () => {
			adding = 'apps';
			error = '';
		})}
		<Integration {ed} app={adding} {target} onchoose={added} />
	{:else if adding === 'apps'}
		{@render back('Add another source', () => (adding = undefined))}
		<div class="grid gap-1">
			{#each apps as app (app.id)}
				<button
					type="button"
					class="flex min-h-11 cursor-pointer items-center gap-3 rounded-xl px-2 text-left font-medium hover:bg-current/5"
					onclick={() => (adding = app.id)}
				>
					<span class="grid size-8 place-items-center rounded-lg bg-current/5">
						<SourceLogo kinds={[kindOf[app.id as keyof typeof kindOf]]} size={16} />
					</span>
					{app.name}
				</button>
			{/each}
		</div>
	{:else if changing}
		<!-- One block per edit session: a new session remounts its lookups, and a callback from an
		     earlier one keeps its own session, which no longer matches. -->
		{#each [changing] as session (session)}
			{@const { index, source } = session}
			{@render back(appNames[source.kind], () => {
				changing = undefined;
				error = '';
			})}
			{#if source.kind === 'posts'}
				<LiveAccount
					did=""
					owner={ownerDid ? 'My account' : undefined}
					onchoose={(did) => replace(session, { authorDid: did })}
				/>
			{:else if source.kind === 'blog'}
				<LivePublication
					{owner}
					{ownerDid}
					value={source.publication}
					{index}
					{available}
					taken={(uri) =>
						feed.sources.some((s, i) => i !== index && s.kind === 'blog' && s.publication === uri)}
					onchange={(uri) => {
						// An empty value means a publication is still to be chosen.
						if (uri !== '') replace(session, { publication: uri });
					}}
				/>
			{:else if source.kind === 'rss'}
				<form
					class="flex min-w-0 gap-2"
					onsubmit={(event) => {
						event.preventDefault();
						if (rss.trim()) replace(session, { url: rss.trim() });
					}}
				>
					<Input
						aria-label="RSS feed URL"
						class="min-w-0 flex-1"
						placeholder="https://example.com/feed.xml"
						inputmode="url"
						autocomplete="off"
						autocapitalize="off"
						bind:value={rss}
						oninput={() => (error = '')}
					/>
					<Button type="submit" size="sm" variant="secondary" disabled={!rss.trim()}>Use</Button>
				</form>
			{:else}
				<LiveEvents
					owner={ownerDid}
					pins={pins ?? source.pins}
					canAdd={sourceLimit(feed)}
					onchange={(next) => {
						if (changing !== session) return;
						pins = next;
						// Apply once every pin is a whole event link; keep typing otherwise.
						const ok = apply((current) => {
							if (!sameSource(current.sources[index], session.source))
								throw new Error('This changed meanwhile. Open it again.');
							return withSource(current, index, {
								pins: next.length ? next : undefined,
								count: Math.max(source.count, next.length)
							});
						});
						if (ok) {
							const updated = readFeed(ed.find(id)!.node) ?? ed.cardFeed(ed.find(id)!.node);
							if (updated) changing = { index, source: updated.sources[index] };
							pins = undefined;
						} else if (next.some((pin) => !pin)) error = '';
					}}
				/>
			{/if}
		{/each}
	{:else}
		<ul class="grid min-w-0 gap-1" aria-label="Sources">
			{#each feed.sources as source, i (i)}
				<li
					class="border-base-200 dark:border-base-700 grid min-w-0 gap-1.5 not-first:border-t not-first:pt-2"
				>
					<div class="flex min-w-0 items-center gap-2">
						<SourceLogo kinds={[source.kind]} size={16} />
						<span class="min-w-0 flex-1 truncate font-medium">{sourceLabel(source, known)}</span>
						<Button
							type="button"
							size="sm"
							variant="ghost"
							class="shrink-0 px-2"
							aria-label="Change {sourceLabel(source, known)}"
							onclick={() => {
								error = '';
								rss = source.url ?? '';
								pins = undefined;
								changing = { index: i, source };
							}}
						>
							{source.kind === 'events' ? 'Pins' : 'Change'}
						</Button>
						{#if feed.sources.length > 1}
							<IconButton
								type="button"
								size="sm"
								label="Remove {sourceLabel(source, known)}"
								onclick={() => apply((current) => withoutSource(current, i))}
							>
								<Icon img={Trash2} size={14} />
							</IconButton>
						{/if}
					</div>
					<div class="flex min-w-0 flex-wrap items-center justify-between gap-x-2 gap-y-1">
						{#if source.kind === 'posts'}
							<div role="group" aria-label="What to show" class="flex gap-0.5">
								{#each [false, true] as media (media)}
									<button
										type="button"
										aria-pressed={!!source.mediaOnly === media}
										class="aria-pressed:bg-base-200 dark:aria-pressed:bg-base-700 min-h-8 cursor-pointer rounded-full px-2.5 text-xs font-medium hover:bg-current/5"
										onclick={() =>
											!!source.mediaOnly !== media &&
											apply((current) => withSource(current, i, { mediaOnly: media || undefined }))}
									>
										{media ? 'Photos' : 'Posts'}
									</button>
								{/each}
							</div>
						{:else if source.kind === 'events' && feed.sources.length === 1}
							<Select
								aria-label="Event order"
								class="min-h-8 py-1 pr-8 pl-2 text-xs"
								value={source.soonest ? 'soonest' : 'newest'}
								onchange={(e) =>
									apply((current) =>
										withSource(current, i, { soonest: e.currentTarget.value === 'soonest' })
									)}
							>
								<option value="soonest">Soonest first</option>
								<option value="newest">Latest first</option>
							</Select>
						{:else}<span></span>{/if}
						{@render count(
							`Items from ${sourceLabel(source, known)}`,
							shownCount(feed, i),
							20,
							(n) => apply((current) => withCount(current, i, n), `count:${i}`)
						)}
					</div>
				</li>
			{/each}
		</ul>
		{#if feed.sources.length > 1}
			<div
				class="border-base-200 dark:border-base-700 flex items-center justify-between gap-2 border-t pt-2"
			>
				<span class="font-medium">Total</span>
				{@render count(
					'Total items',
					feed.count,
					Math.min(
						50,
						feed.sources.reduce((n, s) => n + s.count, 0)
					),
					(n) => apply((current) => withTotal(current, n), 'total')
				)}
			</div>
			<p class="text-base-500 dark:text-base-400 text-xs">Newest first, without duplicates.</p>
		{/if}
		{#if sourceLimit(feed)}
			<Button
				type="button"
				size="sm"
				variant="secondary"
				class="justify-self-start"
				onclick={() => {
					error = '';
					adding = 'apps';
				}}
			>
				<Icon img={Plus} size={14} />Add another source
			</Button>
		{/if}
		{#if layout}
			<div class="border-base-200 dark:border-base-700 grid gap-2 border-t pt-3">
				<LayoutPicker
					entries={ed.listEntries?.(id)}
					options={layoutsFor(feed.sources)}
					current={feed.presentation ?? 'stack'}
					onselect={(presentation) => apply((current) => ({ ...current, presentation }))}
				/>
			</div>
		{/if}
	{/if}
	{#if error}<p role="alert" class="text-sm wrap-anywhere text-red-600 dark:text-red-400">
			{error}
		</p>{/if}
</div>
