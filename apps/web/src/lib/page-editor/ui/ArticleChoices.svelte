<script lang="ts">
	import { Button, Input, Select } from '@atmo-dev/kit';
	import type { EditorState } from '../editor.svelte.ts';
	import { publicationLabels, type Publication } from '../publication-labels.ts';
	import { allowedCard, type IntegrationChoice, type IntegrationTarget } from '../integrations.ts';
	import {
		articlePaste,
		publicArticleUrl,
		publicationUri,
		singleArticleInput
	} from '../article-input.ts';
	import { articleSettings } from '../article-card.ts';
	import type { ArticleLink, ArticleResult } from '../article-lookup.ts';
	import { validateFeed, writingFeed } from '../../page/feed.ts';
	import ActionRow from './ActionRow.svelte';
	import FeedItems from './FeedItems.svelte';
	import Skeleton from './Skeleton.svelte';

	let {
		ed,
		owner,
		target,
		initialInput = '',
		replacing = false,
		combine = false,
		onchoose
	}: {
		ed: EditorState;
		owner?: string;
		target: IntegrationTarget;
		initialInput?: string;
		replacing?: boolean;
		combine?: boolean;
		onchoose: (choice: IntegrationChoice) => void;
	} = $props();
	let input = $state('');
	// Undefined means loading or failed. Only a successful empty read permits the owner's
	// unfiltered documents, which need not belong to a publication.
	let mine = $state.raw<Publication[]>();
	let unavailable = $state(false);
	let result = $state.raw<ArticleResult>();
	let selected = $state('');
	let loading = $state(false);
	let request: AbortController | undefined;
	const link = $derived(allowedCard(target, 'link'));
	const list = $derived((input.trim() ? result?.publications : mine) ?? []);
	const publication = $derived(list.length === 1 ? list[0] : list.find((p) => p.uri === selected));
	const source = $derived(
		publication
			? { kind: 'blog', publication: publication.uri }
			: result?.feed
				? { kind: 'rss', url: result.feed }
				: !input.trim() && owner && owner === ed.did && mine?.length === 0
					? { kind: 'blog' }
					: undefined
	);

	$effect(() => {
		const did = owner;
		mine = undefined;
		unavailable = false;
		if (!did || did !== ed.did || !ed.publications) return;
		let active = true;
		void ed
			.publications()
			.then((items) => {
				if (!active || owner !== did || ed.did !== did) return;
				const valid = items.filter(
					(item) => item.uri.startsWith(`at://${did}/`) && publicationUri(item.uri)
				);
				if (!items.length || valid.length) mine = valid;
			})
			.catch(() => {
				if (active && owner === did && ed.did === did) unavailable = true;
			});
		return () => {
			active = false;
		};
	});

	const paste = articlePaste();
	function reset(value: string) {
		paste.clear();
		request?.abort();
		input = value;
		loading = false;
		selected = '';
		result = undefined;
	}
	async function find(value: string) {
		reset(value);
		if (!value.trim()) return;
		const controller = new AbortController();
		request = controller;
		loading = true;
		try {
			const { lookupArticles } = await import('../article-lookup.ts');
			if (controller.signal.aborted) return;
			const found = await lookupArticles(value, controller.signal);
			if (!controller.signal.aborted) result = found;
		} catch {
			if (!controller.signal.aborted) result = { message: 'Couldn’t load articles. Try again.' };
		} finally {
			if (!controller.signal.aborted) loading = false;
		}
	}
	$effect(() => {
		void ed.did;
		void owner;
		if (singleArticleInput(initialInput)) void find(initialInput);
		else reset(initialInput);
		return () => {
			paste.clear();
			request?.abort();
		};
	});
	function feed(count: number) {
		return validateFeed({ sources: [{ ...source, count }], count });
	}
	function addFeed(count: number) {
		if (!target.feeds || !source) return;
		const next = feed(count);
		if (writingFeed(next)) next.presentation = 'featured';
		onchoose({ kind: 'feed', feed: next });
	}
	function addArticle(item: ArticleLink) {
		const settings = articleSettings(item);
		if (link && settings) onchoose({ kind: 'card', element: link, settings });
		else ed.say('Choose a public article link.');
	}
</script>

<form
	class="flex min-w-0 items-center gap-2"
	onsubmit={(e) => {
		e.preventDefault();
		if (!loading) void find(input);
	}}
>
	<Input
		aria-label="Article, blog, feed or Atmosphere handle"
		placeholder={replacing ? 'Paste an article link' : 'Article, blog, RSS or @handle'}
		enterkeyhint="search"
		autocapitalize="off"
		autocomplete="off"
		spellcheck={false}
		class="min-w-0 flex-1 max-md:text-base"
		data-autofocus
		value={input}
		onpaste={paste.capture}
		onblur={paste.clear}
		oninput={(e) => {
			const value = e.currentTarget.value;
			if (paste.matches(e)) void find(value);
			else reset(value);
		}}
	/>
	<Button
		type="submit"
		size="sm"
		variant="secondary"
		class="min-h-11"
		disabled={!input.trim()}
		aria-busy={loading}
	>
		Find
	</Button>
</form>
{#if loading}
	<Skeleton rows={2} label="Finding articles" />
{:else if result?.message}
	<p role="status" class="px-2 text-sm">{result.message}</p>
{/if}
{#if !input.trim() && unavailable}
	<p role="status" class="px-2 text-sm">Publications unavailable</p>
{:else if !input.trim() && list.length > 1}
	<div class="grid min-w-0 gap-0.5">
		<p class="text-base-500 px-2 text-xs">Your publications</p>
		{#each publicationLabels(list) as item (item.uri)}
			<Button
				type="button"
				class="min-h-11 min-w-0 justify-start"
				variant={selected === item.uri ? 'secondary' : 'ghost'}
				aria-pressed={selected === item.uri}
				onclick={() => (selected = item.uri)}
			>
				<span class="truncate">{item.label}</span>
			</Button>
		{/each}
	</div>
{:else if list.length > 1}
	<Select aria-label="Publication" bind:value={selected}>
		<option disabled value="">Choose a publication</option>
		{#each publicationLabels(list) as item (item.uri)}
			<option value={item.uri}>{item.label}</option>
		{/each}
	</Select>
{:else if list.length === 1}
	<p class="truncate px-2 text-sm font-medium">{list[0].name}</p>
{/if}
{#if result?.link && link && publicArticleUrl(result.link.href)}
	{@const page = result.link}
	{#if source && result.site}
		<ActionRow
			label={replacing ? 'Replace article' : 'Add as article'}
			hint={page.title || page.href}
			onclick={() => addArticle(page)}
		/>
	{:else if source && !replacing}
		<ActionRow
			label="Add as link"
			hint={page.href}
			onclick={() =>
				onchoose({ kind: 'card', element: link, settings: { href: page.href, title: page.title } })}
		/>
	{:else if !source}
		<ActionRow
			label={page.title || (replacing ? 'Replace article' : 'Add article')}
			hint={page.href}
			lines={2}
			onclick={() => addArticle(page)}
		/>
	{/if}
{:else if result?.link && !source && !link}
	<p role="status" class="px-2 text-sm">Choose a blog or feed for this section.</p>
{/if}
{#if source}
	{#if combine}
		<ActionRow label="Add blog" onclick={() => addFeed(5)} />
	{:else if target.feeds}
		<div class="grid gap-0.5">
			<p class="text-base-500 px-2 text-xs">Updates automatically</p>
			<ActionRow label="Latest article" onclick={() => addFeed(1)} />
			<ActionRow label="Recent articles" hint="The last 5 articles" onclick={() => addFeed(5)} />
		</div>
	{/if}
	{#if link}
		<FeedItems
			feed={feed(12)}
			{owner}
			label="Choose an article"
			empty="No articles yet."
			onpick={addArticle}
		/>
	{/if}
{/if}
