<script lang="ts">
	import { Button, Icon, Input } from '@atmo-dev/kit';
	import { ChevronLeft } from '@sketchyicons/svelte';
	import { untrack } from 'svelte';
	import {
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
	import LivePreview from './LivePreview.svelte';
	let {
		ed,
		app,
		target,
		initial = '',
		onback,
		onchoose
	}: {
		ed: EditorState;
		app: string;
		target: IntegrationTarget;
		initial?: string;
		onback: () => void;
		onchoose: (choice: IntegrationChoice) => void;
	} = $props();
	const entry = $derived(integrationEntries(target).find((it) => it.id === app));
	const owner = $derived(ed.publications ? ed.did : undefined);
	let rss = $state(untrack(() => initial));
	let error = $state('');
	const feed = $derived({ sources: [{ kind: 'rss' as const, url: rss, count: 5 }], count: 5 });
	function addRSS() {
		let checked;
		try {
			checked = validateFeed(feed);
		} catch {
			error = 'Enter an RSS or Atom feed address.';
			return;
		}
		onchoose({ kind: 'feed', feed: checked });
	}
</script>

<div
	data-integration={app}
	class="grid min-h-0 min-w-0 content-start gap-3 overflow-y-auto overscroll-contain p-1"
>
	<div class="flex items-center gap-2">
		<Button size="sm" variant="ghost" aria-label="Back" onclick={onback}>
			<Icon img={ChevronLeft} size={16} />
		</Button>
		<h3 class="font-medium">{entry?.name}</h3>
	</div>
	{#if !entry}<p role="alert">Choose another place for this content.</p>
	{:else if app === 'grain'}<GrainPicker
			{ed}
			{initial}
			choose={(settings) =>
				onchoose({ kind: 'card', element: elementOf('grain-gallery')!, settings })}
		/>
	{:else if app === 'bluesky'}<BlueskyChoices {owner} {target} {initial} {onchoose} />
	{:else if app === 'events'}<EventChoices {owner} {target} {initial} {onchoose} />
	{:else if app === 'articles'}<ArticleChoices {ed} {owner} {onchoose} />
	{:else if app === 'rss'}
		<form
			class="grid min-w-0 gap-2"
			onsubmit={(e) => {
				e.preventDefault();
				addRSS();
			}}
		>
			<Input
				aria-label="RSS feed URL"
				placeholder="https://example.com/feed.xml"
				bind:value={rss}
				oninput={() => (error = '')}
			/>
			{#if error}<p role="alert">{error}</p>{/if}
			{#if rss.trim()}<LivePreview {feed} {owner} />{/if}
			<Button type="submit">Add RSS feed</Button>
		</form>
	{/if}
</div>
