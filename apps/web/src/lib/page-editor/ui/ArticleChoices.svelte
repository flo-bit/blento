<script lang="ts">
	import { Button, Select } from '@atmo-dev/kit';
	import type { EditorState } from '../editor.svelte.ts';
	import { publicationLabels, type Publication } from '../publication-labels.ts';
	import { allowedCard, type IntegrationChoice, type IntegrationTarget } from '../integrations.ts';
	import type { Feed } from '../../page/feed.ts';
	import LiveAccount from './LiveAccount.svelte';
	import ActionRow from './ActionRow.svelte';
	import FeedItems from './FeedItems.svelte';
	import Skeleton from './Skeleton.svelte';
	let {
		ed,
		owner,
		target,
		onchoose
	}: {
		ed: EditorState;
		owner?: string;
		target: IntegrationTarget;
		onchoose: (choice: IntegrationChoice) => void;
	} = $props();
	let did = $state<string>();
	let searching = $state(false);
	let selected = $state('');
	let publications = $state.raw<Publication[]>();
	let failed = $state(false);
	let retry = $state(0);
	const actor = $derived(searching ? undefined : (did ?? owner));
	// A single article is an ordinary Link to it.
	const link = $derived(allowedCard(target, 'link'));
	$effect(() => {
		const account = actor;
		void retry;
		selected = '';
		publications = undefined;
		failed = false;
		if (!account) return;
		const controller = new AbortController();
		const request =
			account === owner && ed.publications
				? ed.publications()
				: import('../live.ts').then((live) => live.publications(account, controller.signal));
		void request
			.then((list) => {
				if (controller.signal.aborted) return;
				publications = list;
				if (list.length === 1) selected = list[0].uri;
			})
			.catch(() => {
				if (!controller.signal.aborted) failed = true;
			});
		return () => controller.abort();
	});
	function articles(count: number): Feed {
		return {
			sources: [{ kind: 'blog', count, ...(selected ? { publication: selected } : {}) }],
			count
		};
	}
	const name = $derived(publications?.find((p) => p.uri === selected)?.name);
	const ready = $derived(!!selected || (publications?.length === 0 && actor === owner));
</script>

<LiveAccount
	{did}
	owner={owner ? 'My account' : undefined}
	onchoose={(id) => (did = id)}
	onsearch={(value) => (searching = value)}
/>
{#if actor}
	{#if failed}<p role="alert" class="text-sm">
			Couldn’t load publications. <Button variant="ghost" size="sm" onclick={() => retry++}>
				Retry
			</Button>
		</p>
	{:else if !publications}<Skeleton rows={2} label="Loading publications" />
	{:else}
		{#if publications.length > 1}
			<Select aria-label="Publication" bind:value={selected}>
				<option disabled value="">Choose a publication</option>
				{#each publicationLabels(publications) as publication (publication.uri)}<option
						value={publication.uri}
					>
						{publication.label}
					</option>{/each}
			</Select>
		{:else if !publications.length}<p class="text-sm" role="status">No publications found.</p>{/if}
		{#if ready && target.feeds}
			<div class="grid gap-0.5">
				<p class="text-base-500 px-2 text-xs">Updates automatically</p>
				<ActionRow
					label="Latest article"
					hint={name ? `The newest from ${name}` : 'Your newest article'}
					onclick={() => onchoose({ kind: 'feed', feed: articles(1) })}
				/>
				<ActionRow
					label="Recent articles"
					hint={name ? `The last 5 from ${name}` : 'Your last 5 articles'}
					onclick={() => onchoose({ kind: 'feed', feed: articles(5) })}
				/>
			</div>
		{/if}
		{#if ready && link}
			<FeedItems
				feed={articles(12)}
				{owner}
				label="Choose an article"
				empty="No articles yet."
				onpick={(entry) =>
					link &&
					onchoose({
						kind: 'card',
						element: link,
						settings: { href: entry.href, title: entry.title }
					})}
			/>
		{/if}
	{/if}
{/if}
