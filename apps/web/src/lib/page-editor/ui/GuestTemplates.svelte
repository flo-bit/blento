<script lang="ts">
	import { onDestroy } from 'svelte';
	import { Button, Modal } from '@atmo-dev/kit';
	import Home from '#lib/home/Home.svelte';
	import { starter } from '#lib/home/iterations/starter.ts';
	import type { LayoutId } from '#lib/home/iterations/SwitcherLayouts.ts';
	import type { Choice } from '../design/catalog.ts';
	import type { EditorState } from '../editor.svelte.ts';
	import type GuestDraft from './GuestDraft.svelte';
	import { useTemplates } from '#lib/home/iterations/personal.svelte.ts';
	const account = useTemplates();

	let {
		ed,
		draft
	}: {
		ed: EditorState;
		draft: { switchProblem: () => string | undefined; replace: GuestDraft['replace'] };
	} = $props();
	let selection = $state.raw<{ layout: LayoutId; choice: Choice; doc: EditorState['doc'] }>();
	let switching = $state(false);
	let failed = $state(false);
	let active = true;
	onDestroy(() => (active = false));
	const blocked = $derived(
		selection && selection.doc !== ed.doc
			? 'Your draft changed. Cancel and choose a template again.'
			: draft.switchProblem()
	);

	async function pick(layout: LayoutId, choice: Choice) {
		failed = false;
		selection = { layout, choice, doc: ed.doc };
	}
	async function apply() {
		if (!selection || blocked || switching) return;
		const confirmed = selection;
		switching = true;
		failed = false;
		try {
			const personal = await account?.prepare(confirmed.layout);
			const copy = await starter(
				confirmed.layout,
				confirmed.choice,
				location.origin,
				undefined,
				personal
			);
			if (active)
				await draft.replace(
					copy,
					() =>
						active &&
						personal?.did === account?.current?.did &&
						confirmed === selection &&
						!blocked,
					confirmed.layout === 'blank'
				);
		} catch {
			failed = true;
		} finally {
			switching = false;
		}
	}
	function escape(event: KeyboardEvent) {
		// The open wheel, dialog or image viewer gets Escape first.
		if (event.key !== 'Escape' || event.defaultPrevented || event.isComposing || selection) return;
		if (document.querySelector('[data-fan][aria-expanded=true], [aria-modal=true], dialog[open]'))
			return;
		event.preventDefault();
		history.back();
	}
</script>

<svelte:window onkeydown={escape} />
<Home onpick={pick}>
	{#snippet actions()}
		<Button variant="secondary" class="min-h-11 rounded-full" onclick={() => history.back()}>
			Back to draft
		</Button>
	{/snippet}
</Home>
<Modal
	bind:open={() => !!selection, (open) => !open && (selection = undefined)}
	dismissible={!switching}
	title="Switch templates?"
	description="This will replace your entire draft, including all pages, images and edits. It can’t be undone."
>
	{#if blocked || failed}
		<p role="alert" class="mb-4 text-sm">
			{blocked ?? 'Couldn’t switch templates. Your draft hasn’t been replaced.'}
		</p>
	{/if}
	<div class="flex flex-wrap justify-end gap-2">
		<Button
			variant="secondary"
			data-autofocus
			disabled={switching}
			onclick={() => (selection = undefined)}
		>
			Cancel
		</Button>
		<Button class="red" disabled={!!blocked} loading={switching} onclick={apply}>
			Switch template
		</Button>
	</div>
</Modal>
