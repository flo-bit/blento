<script lang="ts">
	import { onMount } from 'svelte';
	import { Button, Input, Label } from '@atmo-dev/kit';
	import { deleteSite, prepareSiteDeletion } from '../delete-site.remote.ts';
	import type { EditorState } from '../editor.svelte.ts';
	let {
		ed,
		identity,
		blocked,
		busy = $bindable(false),
		oncancel,
		ondeleted
	}: {
		ed: EditorState;
		identity: string;
		blocked: boolean;
		busy?: boolean;
		oncancel: () => void;
		ondeleted: () => void;
	} = $props();
	const id = $props.id();
	let review = $state.raw<ReturnType<typeof prepareSiteDeletion>>();
	onMount(() => {
		if (!blocked) review = prepareSiteDeletion({ did: ed.did });
	});
	let confirmation = $state('');
	let error = $state('');
	const ready = $derived(!busy && !blocked && !error && confirmation === 'DELETE');

	async function remove(did: string, revision: string) {
		if (!ready || ed.did !== did) return;
		busy = true;
		try {
			// Never discard local drafts, including another tab's newer edits.
			await ed.core.drafts.flush();
			if (blocked || ed.did !== did) return;
			await deleteSite({ did, revision });
			ondeleted();
		} catch {
			error =
				'Could not confirm deletion. Check your website, then reopen Account settings to review it again.';
		} finally {
			busy = false;
		}
	}
</script>

{#if blocked || !review}
	<p>Finish or undo pending edits and resolve any draft conflicts before deleting your website.</p>
{:else}
	{#await review}
		<p role="status">Checking website records…</p>
	{:then plan}
		{#if !plan.total || plan.did !== ed.did}
			<p>No published website found for {identity}.</p>
		{:else}
			<p>Permanently delete the website for <strong>{identity}</strong>? This can’t be undone.</p>
			<ul class="list-disc pl-5">
				{#if plan.hasSite}<li>Site settings and navigation</li>{/if}
				{#if plan.pages}<li>{plan.pages} {plan.pages === 1 ? 'page' : 'pages'}</li>{/if}
				{#if plan.legacyRecords}<li>
						{plan.legacyRecords} older Blento {plan.legacyRecords === 1 ? 'record' : 'records'},
						including any Blento home publication
					</li>{/if}
			</ul>
			<p>
				Your account, profile, blog posts, domains, analytics and local drafts stay. Blog links may
				stop working. Cached copies may remain.
			</p>
			<div class="grid gap-1.5">
				<Label for={id}>Type DELETE to confirm</Label>
				<Input
					{id}
					autocomplete="off"
					spellcheck="false"
					bind:value={confirmation}
					disabled={busy || !!error}
				/>
			</div>
			{#if error}<p role="alert">{error}</p>{/if}
			<div class="flex flex-wrap justify-end gap-2">
				<Button variant="secondary" disabled={busy} onclick={oncancel}>Cancel</Button>
				<Button
					class="bg-red-700 text-white hover:bg-red-800 dark:bg-red-700 dark:text-white dark:hover:bg-red-800"
					loading={busy}
					disabled={!ready}
					onclick={() => remove(plan.did, plan.revision)}
				>
					Delete website
				</Button>
			</div>
		{/if}
	{:catch cause}
		<p role="alert">
			{cause?.status === 413
				? 'This website is too large to delete safely in one step.'
				: 'Could not verify the website records. Reopen Account settings to try again.'}
		</p>
	{/await}
{/if}
