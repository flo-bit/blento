<script lang="ts">
	import { Button, Input } from '@atmo-dev/kit';
	import { untrack } from 'svelte';
	import {
		allowedCard,
		integrationEntries,
		type IntegrationChoice,
		type IntegrationTarget
	} from '../integrations.ts';
	import type { EditorState } from '../editor.svelte.ts';
	import { elementOf } from '../registry.ts';
	import { validateFeed } from '../../page/feed.ts';
	import GrainPicker from './GrainPicker.svelte';
	import BlueskyChoices from './BlueskyChoices.svelte';
	import EventChoices from './EventChoices.svelte';
	import ArticleChoices from './ArticleChoices.svelte';
	import CollectionChoices from './CollectionChoices.svelte';
	import ActionRow from './ActionRow.svelte';
	import FeedItems from './FeedItems.svelte';
	let {
		ed,
		app,
		target,
		photosOnly = false,
		initial = '',
		onchoose
	}: {
		ed: EditorState;
		app: string;
		target: IntegrationTarget;
		photosOnly?: boolean;
		initial?: string;
		onchoose: (choice: IntegrationChoice) => void;
	} = $props();
	const entry = $derived(integrationEntries(target, initial).find((it) => it.id === app));
	const owner = $derived(ed.publications ? ed.did : undefined);
	let rss = $state(untrack(() => initial));
	let error = $state('');
	const link = $derived(allowedCard(target, 'link'));
	const feedOf = (count: number) => ({
		sources: [{ kind: 'rss' as const, url: rss, count }],
		count
	});
	const valid = $derived.by(() => {
		try {
			return validateFeed(feedOf(12));
		} catch {
			return undefined;
		}
	});
	function addRSS(count: number) {
		let checked;
		try {
			checked = validateFeed(feedOf(count));
		} catch {
			error = 'Enter an RSS or Atom feed address.';
			return;
		}
		onchoose({ kind: 'feed', feed: checked });
	}
</script>

<div data-integration={app} class="grid min-h-0 min-w-0 grid-cols-1 content-start gap-3 p-1">
	{#if !entry}<p role="alert">Choose another place for this content.</p>
	{:else if app === 'grain'}<GrainPicker
			{ed}
			{initial}
			choose={(settings) =>
				onchoose({ kind: 'card', element: elementOf('grain-gallery')!, settings })}
		/>
	{:else if app === 'bluesky'}<BlueskyChoices {owner} {target} {initial} {photosOnly} {onchoose} />
	{:else if app === 'events'}<EventChoices {owner} {target} {initial} {onchoose} />
	{:else if app === 'collections'}<CollectionChoices {owner} {initial} {onchoose} />
	{:else if app === 'articles'}<ArticleChoices
			{ed}
			{owner}
			{target}
			initialInput={initial}
			{onchoose}
		/>
	{:else if app === 'rss'}
		<form
			class="grid min-w-0 gap-2"
			onsubmit={(e) => {
				e.preventDefault();
				if (target.feeds) addRSS(5);
			}}
		>
			<Input
				aria-label="RSS feed URL"
				placeholder="https://example.com/feed.xml"
				inputmode="url"
				autocapitalize="off"
				autocomplete="off"
				spellcheck={false}
				class="max-md:text-base"
				data-autofocus
				bind:value={rss}
				oninput={() => (error = '')}
			/>
			{#if error}<p role="alert" class="text-sm">{error}</p>{/if}
		</form>
		{#if valid}
			{#if target.feeds}<div class="grid gap-0.5">
					<p class="text-base-500 px-2 text-xs">Updates automatically</p>
					<ActionRow label="Latest item" hint="The newest entry" onclick={() => addRSS(1)} />
					<ActionRow label="Recent items" hint="The last 5 entries" onclick={() => addRSS(5)} />
				</div>{/if}
			{#if link}<FeedItems
					feed={valid}
					label="Choose an item"
					empty="This feed has no items, or couldn’t be read."
					onpick={(entry) =>
						link &&
						onchoose({
							kind: 'card',
							element: link,
							settings: { href: entry.href, title: entry.title }
						})}
				/>{/if}
		{/if}
	{/if}
</div>
