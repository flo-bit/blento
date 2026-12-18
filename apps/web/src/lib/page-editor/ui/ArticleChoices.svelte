<script lang="ts">
	import { Button, Select } from '@atmo-dev/kit';
	import type { EditorState } from '../editor.svelte.ts';
	import { publicationLabels, type Publication } from '../publication-labels.ts';
	import type { IntegrationChoice } from '../integrations.ts';
	import type { Feed } from '../../page/feed.ts';
	import LiveAccount from './LiveAccount.svelte';
	import LivePreview from './LivePreview.svelte';
	let {
		ed,
		owner,
		onchoose
	}: { ed: EditorState; owner?: string; onchoose: (choice: IntegrationChoice) => void } = $props();
	let did = $state<string>();
	let searching = $state(false);
	let selected = $state('');
	let publications = $state.raw<Publication[]>();
	let failed = $state(false);
	let retry = $state(0);
	const actor = $derived(searching ? undefined : (did ?? owner));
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
	{:else if !publications}<p role="status" class="text-sm">Loading publications…</p>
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
		{:else if publications.length === 1}<p class="truncate text-sm font-medium">
				{publications[0].name}
			</p>
		{:else}<p class="text-sm" role="status">No publications found.</p>{/if}
		{#if selected || (!publications.length && actor === owner)}
			<p class="text-base-500 text-xs">Updates automatically</p>
			<div class="flex flex-wrap gap-2">
				{#each [1, 5] as count (count)}<Button
						size="sm"
						variant="secondary"
						onclick={() => onchoose({ kind: 'feed', feed: articles(count) })}
					>
						{count === 1 ? 'Latest article' : 'Recent articles'}
					</Button>{/each}
			</div>
			<LivePreview feed={articles(5)} {owner} />
		{/if}
	{/if}
{/if}
