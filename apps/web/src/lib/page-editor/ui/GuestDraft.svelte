<script lang="ts">
	import { Button, Modal } from '@atmo-dev/kit';
	import { user } from '#lib/atproto/index.ts';
	import { atProtoLoginModalState } from '#lib/atproto/LoginModal.svelte';
	import type { EditorState } from '../editor.svelte.ts';
	import type { SiteIcons } from '../site-icons.ts';
	import { discardTrial, trialWriter } from '../guest.ts';
	let {
		ed,
		guest,
		icons,
		preparing,
		open = $bindable(false)
	}: {
		ed: EditorState;
		icons: SiteIcons;
		preparing: boolean;
		guest: { failed: boolean };
		open?: boolean;
	} = $props();
	let status = $state<'pending' | 'saved' | 'failed'>('pending');
	const write = trialWriter();
	$effect(() => {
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
		void write(doc, icons.file(doc.site.value))
			.then((saved) => {
				if (active && saved) status = 'saved';
			})
			.catch(() => {
				if (active) status = 'failed';
			});
		return () => {
			active = false;
		};
	});
	let confirming = $state(false);
	async function startOver() {
		if (status !== 'saved') return;
		try {
			await discardTrial();
			window.location.reload();
		} catch {
			ed.say('Could not remove the draft.');
		}
	}
	function signIn() {
		open = false;
		atProtoLoginModalState.show();
	}
</script>

<svelte:window
	onbeforeunload={(event) => {
		if (status !== 'saved') event.preventDefault();
	}}
/>
<button
	type="button"
	class="text-base-600 dark:text-base-400 cursor-pointer text-xs underline-offset-4 hover:underline max-sm:hidden"
	onclick={() => (open = true)}
>
	{status === 'saved'
		? 'Saved in this browser'
		: status === 'pending'
			? 'Saving locally…'
			: 'Not saved'}
</button>
<Button size="sm" onclick={() => (open = true)}>Publish</Button>
{#if status === 'failed' && !open}<div
		role="alert"
		class="bg-base-900 fixed inset-x-0 top-13 p-2 text-center text-sm text-white"
	>
		This draft is only in memory. Keep this tab open.
	</div>{/if}
<Modal
	bind:open
	title="Ready to publish?"
	description="Your draft is saved in this browser. Sign in to review it before publishing. You can only import it into an empty site."
>
	<div class="grid gap-4">
		{#if status === 'failed'}<p role="alert" class="text-sm">
				We couldn’t save this draft locally. Don’t leave this tab yet.
			</p>
		{:else if user.did}<Button disabled={status !== 'saved'} href="/{user.did}/edit">
				Open my editor
			</Button>
		{:else}<Button disabled={status !== 'saved'} onclick={signIn}>Sign in to continue</Button>{/if}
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
