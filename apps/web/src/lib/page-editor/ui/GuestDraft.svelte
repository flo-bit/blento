<script lang="ts">
	import { Button, Modal } from '@atmo-dev/kit';
	import { user } from '#lib/atproto/index.ts';
	import { atProtoLoginModalState } from '#lib/atproto/LoginModal.svelte';
	import type { EditorState } from '../editor.svelte.ts';
	import type { SiteIcons } from '../site-icons.ts';
	import type { TrialWriter } from '../guest.ts';
	let {
		ed,
		guest,
		icons,
		preparing,
		buffered,
		open = $bindable(false)
	}: {
		ed: EditorState;
		icons: SiteIcons;
		preparing: boolean;
		buffered: boolean;
		guest: { failed: boolean; writer: TrialWriter };
		open?: boolean;
	} = $props();
	let status = $state<'pending' | 'saved' | 'failed'>('pending');
	let conflict = $state(false);
	let confirming = $state(false);
	let leaving = false;
	$effect(() => {
		if (conflict) return;
		const doc = ed.doc;
		if (preparing) {
			status = 'pending';
			return;
		}
		if (guest.failed) {
			status = 'failed';
			return;
		}
		status = 'pending';
		let active = true;
		void guest.writer
			.write(doc, icons.file(doc.site.value))
			.then((saved) => {
				if (!active) return;
				if (saved === false) conflict = true;
				else if (saved) status = 'saved';
			})
			.catch(() => {
				if (active) status = 'failed';
			});
		return () => {
			active = false;
		};
	});
	function reload() {
		leaving = true;
		window.location.reload();
	}
	async function startOver() {
		if (status !== 'saved' || conflict) return;
		try {
			if (await guest.writer.discard()) return reload();
			confirming = false;
			conflict = true;
			open = true;
		} catch {
			ed.say('Could not remove the draft.');
		}
	}
	async function continueToEditor() {
		if (status !== 'saved' || conflict) return;
		// The draft may have changed elsewhere even if we haven't typed since opening it.
		try {
			if (!(await guest.writer.check())) {
				conflict = true;
				return;
			}
		} catch {
			status = 'failed';
			return;
		}
		if (!open || status !== 'saved' || conflict) return;
		open = false;
		if (user.did) window.location.assign(`/${user.did}/edit`);
		else atProtoLoginModalState.show();
	}
</script>

<svelte:window
	onbeforeunload={(event) => {
		if (!leaving && (conflict || status !== 'saved')) event.preventDefault();
	}}
/>
<button
	type="button"
	class="text-base-600 dark:text-base-400 cursor-pointer text-xs underline-offset-4 hover:underline max-sm:hidden"
	onclick={() => (open = true)}
>
	{conflict
		? 'Not saved'
		: buffered && status !== 'failed'
			? 'Editing…'
			: status === 'saved'
				? 'Saved in this browser'
				: status === 'pending'
					? 'Saving locally…'
					: 'Not saved'}
</button>
<Button size="sm" onclick={() => (open = true)}>Publish</Button>
{#if (conflict || status === 'failed') && !open}<div
		role="alert"
		class="bg-base-900 fixed inset-x-0 top-13 p-2 text-center text-sm text-white"
	>
		{#if conflict}
			Another tab changed the draft. Edits here aren’t saved.
			<button type="button" class="cursor-pointer underline" onclick={() => (open = true)}>
				Review
			</button>
		{:else}This draft is only in memory. Keep this tab open.{/if}
	</div>{/if}
<Modal
	bind:open
	title={conflict ? 'Draft changed in another tab' : 'Ready to publish?'}
	description={conflict
		? 'Edits in this tab aren’t saved. Reloading will discard them and open the latest draft in this browser.'
		: status === 'saved'
			? 'Your draft is saved in this browser. You can only import it into an empty site.'
			: status === 'pending'
				? 'Saving your draft in this browser…'
				: 'We couldn’t save this draft locally. Don’t leave this tab yet.'}
>
	<div class="grid gap-4">
		{#if conflict}
			<Button variant="secondary" data-autofocus onclick={() => (open = false)}>
				Stay in this tab
			</Button>
			<Button onclick={reload}>Reload latest</Button>
		{:else}
			{#if status !== 'failed'}<Button disabled={status !== 'saved'} onclick={continueToEditor}>
					{user.did ? 'Open my editor' : 'Sign in to continue'}
				</Button>{/if}
			<Button variant="ghost" onclick={() => (open = false)}>Keep editing</Button>
			{#if status === 'saved'}<button
					type="button"
					class="text-base-500 cursor-pointer text-xs underline underline-offset-4"
					onclick={() => {
						open = false;
						confirming = true;
					}}
				>
					Discard local draft…
				</button>{/if}
		{/if}
	</div>
</Modal>
<Modal
	bind:open={confirming}
	title="Discard this draft?"
	description="This deletes the pages and images in this browser’s guest draft. It can’t be undone. Published sites won’t change."
>
	<div class="flex justify-end gap-2">
		<Button variant="secondary" data-autofocus onclick={() => (confirming = false)}>
			Keep draft
		</Button><Button class="red" onclick={startOver}>Discard draft</Button>
	</div>
</Modal>
