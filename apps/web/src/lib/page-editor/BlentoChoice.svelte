<script lang="ts">
	import { onMount, type Snippet } from 'svelte';
	import { Button } from '@atmo-dev/kit';
	import { draftKey, type PageDocument } from '@atmo-dev/kit/page-editor/core';
	import { pageKey } from '@blento/legacy-migrate';
	import { startingPoint, type BlentoReview, type StartingPoint } from './drafts.ts';
	import { reuseBlento } from './import.remote.ts';
	import { hasTrial } from './guest.ts';

	let {
		doc,
		handle,
		write,
		offer,
		editor
	}: {
		doc: PageDocument;
		handle: string;
		write: boolean;
		offer: boolean;
		editor: Snippet<[PageDocument, BlentoReview]>;
	} = $props();
	let ready = $state.raw<StartingPoint>();
	let busy = $state(true);
	let problem = $state('');
	let canChoose = $state(false);
	let guestDraft = $state(false);

	async function open(action?: 'reuse' | 'fresh') {
		busy = true;
		problem = '';
		const did = doc.did;
		const legacyHome = draftKey(did, 'page.atmo.page', pageKey(did, 'blento.self'));
		try {
			const saved = await startingPoint(did, undefined, legacyHome);
			// Pre-choice Blento edits used the deterministic home as their replay base.
			if (saved.base || !offer || (saved.existing && !saved.legacyDraft)) {
				ready = saved.base ?? { doc };
				return;
			}
			canChoose = !saved.existing;
			if (!action && !saved.legacyDraft) {
				guestDraft = write && (await hasTrial().catch(() => false));
				return;
			}
			let choice: StartingPoint = { doc };
			if (action === 'reuse' || saved.legacyDraft) {
				const result = await reuseBlento(did);
				if (!result.doc) {
					problem = result.problem;
					return;
				}
				choice = result;
			}
			const { base } = await startingPoint(did, choice, saved.legacyDraft ? legacyHome : undefined);
			if (!base) throw new Error('Another draft exists');
			ready = base;
		} catch {
			if (!offer) {
				ready = { doc };
				return;
			}
			problem = 'Couldn’t open your draft. Check your connection and browser storage, then reload.';
		} finally {
			busy = false;
		}
	}
	onMount(() => {
		void open();
	});
</script>

{#if ready}
	{@render editor(ready.doc, ready.review ?? false)}
{:else}
	<main class="atmo grid min-h-dvh place-content-center gap-5 p-6 text-center">
		{#if canChoose}
			<h1 class="text-xl font-semibold">Your page for @{handle}</h1>
			<p>
				{guestDraft
					? 'Choose Start fresh to review your browser draft.'
					: 'Nothing changes until you publish.'}
			</p>
			<div class="flex flex-wrap justify-center gap-2">
				<Button disabled={busy} onclick={() => open('reuse')}>Reuse my Blento</Button>
				<Button variant="secondary" disabled={busy} onclick={() => open('fresh')}>
					Start fresh
				</Button>
			</div>
		{:else if busy}
			<p role="status">Opening your draft…</p>
		{/if}
		{#if problem}<p class="max-w-sm" role="alert">{problem}</p>{/if}
	</main>
{/if}
