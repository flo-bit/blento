<script lang="ts">
	import { tick, untrack } from 'svelte';
	import { MediaQuery } from 'svelte/reactivity';
	import { Button, Icon, IconButton, Input, Label, Modal, Select } from '@atmo-dev/kit';
	import { Trash2 } from '@sketchyicons/svelte';
	import { feedNames, newFeed, validateFeed, type Feed, type FeedSource } from '../../page/feed.ts';
	import Sheet from './Sheet.svelte';

	type Publication = { uri: string; name: string };
	let {
		feed,
		creating,
		publications,
		onsave,
		oncancel
	}: {
		feed: Feed;
		creating: boolean;
		publications?: () => Promise<Publication[]>;
		onsave: (next: Feed) => string | undefined;
		oncancel: () => void;
	} = $props();
	const id = $props.id();
	const phone = new MediaQuery('(width < 48rem)', false);
	const Dialog = $derived(phone.current ? Sheet : Modal);
	let rows = $state(untrack(() => structuredClone(feed.sources)));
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
	const title = $derived(
		creating ? (rows.length === 1 ? feedNames[rows[0].kind] : 'Add feed') : 'Edit feed'
	);
	const blog = $derived(rows.some((s) => s.kind === 'blog'));
	const rss = $derived(blog || rows.some((s) => s.kind === 'rss'));
	const control = 'min-h-10 py-2 pl-3 pr-8 text-sm';
	const counts = [1, 2, 3, 5, 10, 15, 20];
	const kinds = Object.keys(feedNames) as FeedSource['kind'][];
	const more = $derived(
		kinds.filter((kind) =>
			kind === 'blog' ? !blog : kind === 'rss' ? !rss : kind === 'posts' || !taken(kind)
		)
	);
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
		if (kind === 'blog' && blog)
			source.publication = available?.find((p) => !taken('blog', p.uri))?.uri ?? '';
		if (kind === 'posts' && rows.some((s) => s.kind === 'posts' && !s.authorDid))
			source.authorDid = '';
		rows.push(source);
		error = '';
		await tick();
		document
			.getElementById(`${id}-${rows.length - 1}`)
			?.querySelector<HTMLElement>('input,select')
			?.focus();
	}
	async function pin(source: FeedSource, i: number) {
		source.pins = [...(source.pins ?? []), ''];
		await tick();
		document.getElementById(`${id}-${i}-pin-${source.pins.length}`)?.focus();
	}
	function submit(event: SubmitEvent) {
		event.preventDefault();
		try {
			const next = validateFeed({ sources: $state.snapshot(rows), count });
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
>
	<form
		class="grid min-w-0 gap-4 [&_:is(input,select,button,summary)]:scroll-mb-20"
		onsubmit={submit}
		oninput={() => (error = '')}
	>
		{#each rows as source, i (i)}
			{@const custom =
				source.publication !== undefined && !available?.some((p) => p.uri === source.publication)}
			<div
				id="{id}-{i}"
				class="border-base-200 dark:border-base-700 grid min-w-0 gap-2 not-first:border-t not-first:pt-4"
			>
				{#if !creating || rows.length > 1}
					<div class="flex items-center justify-between gap-2">
						<h3 class="font-medium">{feedNames[source.kind]}</h3>
						{#if rows.length > 1}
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
						{/if}
					</div>
				{/if}
				{#if source.kind === 'blog'}
					<Label for="{id}-publication-{i}">Publication</Label>
					<Select
						id="{id}-publication-{i}"
						aria-label="Publication {i + 1}"
						class={control}
						wrapperClass="min-w-0"
						value={custom ? 'other' : (source.publication ?? '')}
						onchange={(e) => {
							const value = e.currentTarget.value;
							source.publication = value === 'other' ? '' : value || undefined;
						}}
					>
						<option value="" disabled={source.publication !== undefined && taken('blog')}>
							All my blog posts
						</option>
						{#each available ?? [] as pub (pub.uri)}
							<option
								value={pub.uri}
								disabled={source.publication !== pub.uri && taken('blog', pub.uri)}
							>
								{pub.name || pub.uri}
							</option>
						{/each}
						<option value="other">Other publication…</option>
					</Select>
					{#if custom}
						<Input
							aria-label="Publication URI"
							placeholder="at://did:…/site.standard.publication/…"
							autocomplete="off"
							autocapitalize="off"
							inputmode="url"
							value={source.publication ?? ''}
							oninput={(e) => (source.publication = e.currentTarget.value)}
						/>
					{/if}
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
					<Select
						aria-label="Bluesky account {i + 1}"
						class={control}
						wrapperClass="min-w-0"
						value={source.authorDid === undefined ? 'own' : 'other'}
						onchange={(e) => (source.authorDid = e.currentTarget.value === 'own' ? undefined : '')}
					>
						<option
							value="own"
							disabled={rows.some(
								(s, j) => i !== j && s.kind === 'posts' && s.authorDid === undefined
							)}
						>
							My posts
						</option>
						<option value="other">Another account…</option>
					</Select>
					{#if source.authorDid !== undefined}
						<Input
							aria-label="Account DID {i + 1}"
							placeholder="did:plc:…"
							autocomplete="off"
							autocapitalize="off"
							value={source.authorDid}
							oninput={(e) => (source.authorDid = e.currentTarget.value)}
						/>
					{/if}
					<p class="text-base-600 dark:text-base-400 text-sm">Replies are excluded.</p>
				{:else}
					<p class="text-sm">Events you host.</p>
					{#if rows.length === 1}
						<Select
							aria-label="Event order"
							class={control}
							value={source.soonest ? 'soonest' : 'newest'}
							onchange={(e) => (source.soonest = e.currentTarget.value === 'soonest')}
						>
							<option value="soonest">Soonest first</option><option value="newest">
								Latest start first
							</option>
						</Select>
					{/if}
					{#each source.pins ?? [] as uri, j (j)}
						<div class="flex min-w-0 items-center gap-1">
							<Input
								id="{id}-{i}-pin-{j + 1}"
								class="min-w-0"
								aria-label="Pinned event URI {j + 1}"
								inputmode="url"
								autocomplete="off"
								autocapitalize="off"
								placeholder="at://did:…/community.lexicon.calendar.event/…"
								value={uri}
								oninput={(e) => (source.pins![j] = e.currentTarget.value)}
							/>
							<IconButton
								type="button"
								label="Unpin event {j + 1}"
								class="size-10 shrink-0"
								onclick={() => source.pins?.splice(j, 1)}
							>
								<Icon img={Trash2} size={16} />
							</IconButton>
						</div>
					{/each}
					{#if source.pins?.length}<p class="text-base-600 dark:text-base-400 text-sm">
							Pinned events count toward the limit and stay first until removed.
						</p>{/if}
					{#if used < 8}<Button
							type="button"
							size="sm"
							variant="secondary"
							onclick={() => pin(source, i)}
						>
							Pin an event
						</Button>{/if}
				{/if}
				<div class="flex items-center justify-between gap-2">
					<Label for="{id}-count-{i}">Limit</Label>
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
						{#each counts.includes(source.count) ? counts : [...counts, source.count].sort((a, b) => a - b) as n (n)}<option
								value={String(n)}
							>
								{n}
							</option>{/each}
					</Select>
				</div>
			</div>
		{/each}
		{#if used < 8}
			{#if rss}<div class="flex flex-wrap gap-2">
					{#if blog}<Button type="button" variant="secondary" size="sm" onclick={() => add('blog')}>
							Add publication
						</Button>{/if}
					<Button type="button" variant="secondary" size="sm" onclick={() => add('rss')}>
						Add RSS
					</Button>
				</div>{/if}
			{#if more.length}<details class="min-w-0 text-sm">
					<summary class="cursor-pointer py-2 font-medium">More sources</summary>
					<div class="flex flex-wrap gap-2 pt-2">
						{#each more as kind (kind)}
							<Button type="button" size="sm" variant="secondary" onclick={() => add(kind)}>
								{feedNames[kind]}
							</Button>
						{/each}
					</div>
				</details>{/if}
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
		{#if !publications}<p class="text-base-600 dark:text-base-400 text-sm">
				Sign in to preview live content.
			</p>{/if}
		<div
			class="bg-base-50 dark:bg-base-925 border-base-200 dark:border-base-800 sticky -bottom-8 -mx-5 -mb-8 grid gap-2 border-t px-5 pt-3 pb-5 md:-bottom-7 md:-mx-7 md:-mb-7 md:px-7"
		>
			{#if error}<p role="alert" class="text-sm wrap-anywhere text-red-600 dark:text-red-400">
					{error}
				</p>{/if}
			<div class="flex justify-end gap-2">
				<Button type="button" variant="ghost" onclick={oncancel}>Cancel</Button><Button
					type="submit"
				>
					{creating ? 'Add card' : 'Save changes'}
				</Button>
			</div>
		</div>
	</form>
</Dialog>
