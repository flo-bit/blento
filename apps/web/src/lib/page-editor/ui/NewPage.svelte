<script lang="ts">
	import { Button, Input } from '@atmo-dev/kit';
	import { onDestroy } from 'svelte';
	import { page } from '$app/state';
	import { addMenuPage } from '../header.ts';
	import type { EditorState } from '../editor.svelte.ts';
	import { readChoice } from '../design/catalog.ts';
	import Fan from '#lib/home/iterations/SwitcherFan.svelte';
	import type { LayoutId } from '#lib/home/iterations/SwitcherLayouts.ts';
	import { layoutDocument } from '#lib/home/iterations/edit-draft.ts';
	import { applyLayout } from '#lib/home/iterations/apply-layout.ts';
	import { starter, starterView } from '#lib/home/iterations/starter.ts';
	import { release, revive } from '#lib/home/iterations/revive.ts';
	import { SITE } from '#lib/home/iterations/preview-content.ts';
	import { useTemplates } from '#lib/home/iterations/personal.svelte.ts';
	import { personalize } from '#lib/home/iterations/personal.ts';
	const account = useTemplates();
	import Section from '#lib/atmo/view/Section.svelte';
	import SectionFrame from '#lib/atmo/view/SectionFrame.svelte';
	import { editorTheme } from '#lib/atmo/theme.ts';
	import ContextProvider from '#lib/website/view/ContextProvider.svelte';
	let { ed, ondone, oncancel }: { ed: EditorState; ondone: () => void; oncancel?: () => void } =
		$props();
	let title = $state('');
	let selected = $state<LayoutId>('blank');
	let busy = $state(false);
	let failed = $state(false);
	let active = true;
	onDestroy(() => (active = false));
	const theme = $derived(ed.doc.site.value.theme);
	const choice = $derived(readChoice(theme, document.documentElement.classList.contains('dark')));
	const look = $derived(editorTheme(theme, undefined, theme));
	$effect(() => {
		if (!oncancel) void account?.prepare(selected).catch(() => {});
	});
	const preview = $derived.by(() => {
		if (oncancel || selected === 'blank') return;
		const doc = layoutDocument(selected, choice, SITE);
		applyLayout(doc, selected);
		doc.site.value.theme = theme;
		const personal = account?.current;
		const entries = personal && personalize(doc, selected, personal);
		if (personal) doc.did = ed.did;
		// Its data too: card views read their page host from context, as on a published page.
		return starterView(doc, {
			media: (url) => url.replace(SITE, page.url.origin),
			entries
		});
	});
	async function create() {
		if (busy || !title.trim()) return;
		busy = true;
		failed = false;
		const current = ed.open;
		const pageDoc = ed.doc;
		try {
			const personal = await account?.prepare(selected);
			const copy =
				selected === 'blank'
					? undefined
					: await starter(selected, choice, location.origin, undefined, personal);
			if (!active) return;
			if (current !== ed.open || pageDoc !== ed.doc || personal?.did !== account?.current?.did)
				throw Error('Page changed');
			const doc = copy && revive(copy.doc, copy.images);
			let added;
			try {
				added = addMenuPage(ed, title, doc);
				if (!added) throw Error('Cannot add page');
			} finally {
				if (!added && doc) release(doc);
			}
			ondone();
		} catch {
			failed = true;
		} finally {
			busy = false;
		}
	}
</script>

<form
	class="flex min-h-0 flex-1 flex-col gap-3"
	onsubmit={(e) => {
		e.preventDefault();
		void create();
	}}
>
	<Input
		aria-label={oncancel ? 'New page name' : 'Page title'}
		placeholder="Page title"
		maxlength={64}
		disabled={busy}
		bind:value={title}
	/>
	{#if !oncancel}
		<div
			data-page-sample
			class="border-base-200 dark:border-base-700 h-[min(31dvh,16rem)] min-h-16 overflow-y-auto rounded-xl border"
		>
			{#if !preview}
				<p class="text-base-500 grid h-full place-items-center text-sm">Empty page</p>
			{:else}{#key selected}
					<div
						inert
						data-atmo-site="sample"
						data-card-palette
						class={[
							'@container/wrapper min-h-full overflow-clip bg-(--theme-page-bg) text-(--theme-text)',
							look.scheme
						]}
						style:zoom={0.55}
						{...look.attributes}
					>
						{#if preview.sample}<p class="py-2 text-center">
								{preview.sample} · Not published
							</p>{/if}
						<ContextProvider data={preview.data}>
							{#each preview.view.sections as node (node.id)}
								{#if node.type !== 'profile'}<SectionFrame look={node.frame} side={false}>
										<Section {node} isMobile={false} />
									</SectionFrame>{/if}
							{/each}
						</ContextProvider>
					</div>
				{/key}{/if}
		</div>
	{/if}
	<div class="min-h-32 shrink-0" inert={busy}>
		<Fan
			embedded
			fan="layout"
			layout={selected}
			{choice}
			mix={undefined}
			onlayout={(id) => {
				selected = id;
				failed = false;
			}}
			onchoice={() => {}}
			ontry={() => {}}
		/>
	</div>
	{#if failed}<p role="alert" class="text-sm">Couldn’t load this layout. Try again.</p>{/if}
	<div class="flex gap-2">
		{#if oncancel}<Button type="button" variant="ghost" onclick={oncancel}>Cancel</Button>{/if}
		<Button class="flex-1" type="submit" disabled={busy || !title.trim()}>
			{busy ? 'Adding…' : oncancel ? 'Create page' : 'Add page'}
		</Button>
	</div>
</form>
