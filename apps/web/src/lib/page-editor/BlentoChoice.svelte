<script lang="ts">
	import { count } from '#lib/product.ts';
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
		revision,
		editor
	}: {
		doc: PageDocument;
		handle: string;
		write: boolean;
		offer: boolean;
		revision?: string;
		editor: Snippet<[PageDocument, BlentoReview, Transfer, boolean]>;
	} = $props();
	type Transfer = 'ask' | 'skip' | { revision?: string };
	let transfer = $state.raw<Transfer>('skip');
	let choseBlank = $state(false);
	let ready = $state.raw<StartingPoint>();
	let busy = $state(true);
	let problem = $state('');
	let canChoose = $state(false);
	let guestDraft = $state(false);

	async function open(action?: 'reuse' | 'fresh' | 'continue') {
		busy = true;
		problem = '';
		const did = doc.did;
		const legacyHome = draftKey(did, 'page.atmo.page', pageKey(did, 'blento.self'));
		try {
			const saved = await startingPoint(did, undefined, legacyHome);
			// Pre-choice Blento edits used the deterministic home as their replay base.
			if (saved.base || !offer || (saved.existing && !saved.legacyDraft)) {
				// A previous Start fresh reserves a home key, not an edited owner draft.
				// Keep that explicit Blento choice. Never import on a competing choice.
				choseBlank = saved.base?.doc.origin === 'blank';
				if (!action && write && !saved.existing && (!saved.base || choseBlank))
					transfer = revision ? { revision } : 'ask';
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
			if (
				action === 'continue' &&
				!saved.existing &&
				base.doc.origin === 'blank' &&
				base.doc.site.value.home === doc.site.value.home
			)
				transfer = { revision };
			choseBlank = base.doc.origin === 'blank';
			ready = base;
			if (action === 'reuse' && base.doc.origin === 'legacy') count('start_blento');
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
	{@render editor(ready.doc, ready.review ?? false, transfer, choseBlank)}
{:else}
	<main class="atmo grid min-h-dvh place-content-center gap-5 p-6 text-center">
		{#if canChoose}
			<h1 class="text-xl font-semibold">Your page for @{handle}</h1>
			<p>Nothing changes until you publish.</p>
			<div class="grid gap-2">
				{#if guestDraft}
					<Button disabled={busy} onclick={() => open('continue')}>Continue my draft</Button>
				{/if}
				<Button
					variant={guestDraft ? 'secondary' : 'primary'}
					disabled={busy}
					onclick={() => open('reuse')}
				>
					Reuse my Blento
				</Button>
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
