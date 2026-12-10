<script lang="ts">
	/**
	 * The editor of a whole site (docs/phase-2.md, PR 9): one document with every page, each page
	 * edited by its own editor (`Editor.svelte`, with the Bento, Links or Sections tools for its
	 * kind), switched in place. The pages and the menu are managed in `PagesPanel`. A save
	 * from any page writes every changed page and the site record, and deletes removed pages last.
	 */
	import { Icon } from '@atmo-dev/kit';
	import * as TID from '@atcute/tid';
	import ChevronDown from '@sketchyicons/svelte/icons/chevron-down';
	import type { WebsiteData } from '#lib/types.ts';
	import type { AtmoView } from '#lib/page/types.ts';
	import { markStored } from '../write/save.ts';
	import Editor from './Editor.svelte';
	import type { PageView } from './load.server.ts';
	import PagesPanel from './PagesPanel.svelte';
	import { isHome, navigationOf, navPage, startSite, titleOf, type FirstKind } from './pages.ts';
	import FirstPage from './ui/FirstPage.svelte';
	import FirstLook from './ui/FirstLook.svelte';
	import { snapshotOf, type EditorSession } from './session.ts';
	import type { EditorDoc } from './tree.ts';

	type Loaded = WebsiteData & {
		atmo: AtmoView;
		pageViews?: Record<string, PageView>;
		editor: EditorDoc;
		editorPds?: string;
		atmoWrite?: boolean;
	};

	let { data }: { data: Loaded } = $props();

	// svelte-ignore state_referenced_locally
	const doc: EditorDoc = structuredClone(data.editor);
	markStored(doc);
	const session: EditorSession = { pending: {} };

	let current = $state(doc.pages[0].rkey);
	let revision = $state(0);
	let panelOpen = $state(false);
	// A save is writing: pages and the menu stay as they are until it is done.
	let saving = $state(false);
	// Nothing stored yet: what the first page is, asked once before the editor opens.
	let blank = $state(!!doc.blank);
	// The pages panel opens with its new page form (a site of several pages, just started).
	let addingPage = $state(false);
	// Then, once, its look: optional, the classic look stays when skipped.
	let picking: FirstKind | undefined = $state();

	function start(kind: FirstKind) {
		// The choice is the first edit: the new page can be saved as it is.
		session.saved = snapshotOf(doc);
		startSite(doc, kind, kind === 'posts' ? TID.now() : undefined);
		blank = false;
		picking = kind;
	}

	function looked() {
		const kind = picking;
		picking = undefined;
		revision++;
		if (kind === 'multipage') {
			addingPage = true;
			panelOpen = true;
		}
	}

	const home = doc.pages[0].rkey;
	const page = $derived.by(() => {
		void revision;
		return doc.pages.find((entry) => entry.rkey === current) ?? doc.pages[0];
	});
	const multipage = $derived.by(() => {
		void revision;
		return doc.pages.length > 1 || navigationOf(doc).length > 0;
	});
	const menu = $derived.by(() => {
		void revision;
		return navigationOf(doc);
	});

	/** The page as the published site draws it; a page added in this session has no drawing yet. */
	function pageData(rkey: string): { data: Loaded; drawn: boolean } {
		if (rkey === home) return { data, drawn: true };
		const view = data.pageViews?.[rkey];
		if (view) {
			return {
				data: { ...data, atmo: view.atmo, additionalData: view.additionalData },
				drawn: true
			};
		}
		return { data: { ...data, atmo: { ...data.atmo, sections: [] } }, drawn: false };
	}

	function open(rkey: string) {
		current = rkey;
		// On a phone the panel covers the page: get out of the way.
		if (typeof window !== 'undefined' && window.innerWidth < 640) panelOpen = false;
		window.scrollTo({ top: 0 });
	}
</script>

{#snippet pages()}
	<button
		type="button"
		class="text-base-600 hover:text-base-900 dark:text-base-400 dark:hover:text-base-50 hover:bg-base-100 dark:hover:bg-base-900 ml-1 flex min-w-0 items-center gap-1 rounded-lg px-2 py-1 text-sm"
		aria-expanded={panelOpen}
		aria-label="Pages"
		disabled={saving}
		onclick={() => (panelOpen = !panelOpen)}
	>
		<span class="text-base-400 dark:text-base-600">/</span>
		<span class="truncate" data-atmo-current-page>{titleOf(doc, page)}</span>
		<Icon img={ChevronDown} size={14} class="shrink-0" />
	</button>
{/snippet}

{#snippet header()}
	<!-- The site's menu as the published page shows it; a page of this site opens here. -->
	{#if menu.length}
		<nav
			aria-label="Site menu"
			class="mx-auto flex max-w-lg flex-wrap items-center gap-x-5 gap-y-1 px-8 pt-4 text-sm font-medium @5xl/wrapper:max-w-4xl @5xl/wrapper:px-12"
		>
			{#each menu as entry, index (entry.uri + index)}
				{@const target = navPage(doc, entry)}
				{#if target}
					<button
						type="button"
						disabled={saving}
						class={[
							'transition-colors',
							target.rkey === current
								? 'text-accent-600 dark:text-accent-400'
								: 'text-base-600 hover:text-base-900 dark:text-base-400 dark:hover:text-base-50'
						]}
						onclick={() => open(target.rkey)}
					>
						{entry.label}
					</button>
				{:else}
					<span class="text-base-500 dark:text-base-500">{entry.label} ↗</span>
				{/if}
			{/each}
		</nav>
	{/if}
{/snippet}

{#if panelOpen}
	<div inert={saving} class="contents">
		<PagesPanel
			{doc}
			{current}
			{revision}
			adding={addingPage}
			onchange={() => revision++}
			onopen={open}
			onclose={() => (panelOpen = false)}
		/>
	</div>
{/if}

{#if blank}
	<FirstPage onpick={start} />
{:else if picking}
	<FirstLook
		{doc}
		avatar={data.profile?.avatar}
		name={data.profile?.displayName || data.handle}
		ondone={looked}
	/>
{:else}
	{#key current}
		{@const shown = pageData(current)}
		<div
			data-atmo-page={current}
			data-atmo-home={isHome(doc, page) ? '' : undefined}
			class={[panelOpen && 'sm:pl-88']}
		>
			<Editor
				data={shown.data}
				{doc}
				pageKey={current}
				{session}
				{revision}
				drawn={shown.drawn}
				bind:saving
				bind:pagesOpen={panelOpen}
				{pages}
				header={multipage ? header : undefined}
			/>
		</div>
	{/key}
{/if}
