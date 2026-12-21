<script lang="ts">
	import { Button, Modal } from '@atmo-dev/kit';
	import { tick, untrack } from 'svelte';
	import { count } from '#lib/product.ts';
	import { user } from '#lib/atproto/index.ts';
	import { atProtoLoginModalState } from '#lib/atproto/LoginModal.svelte';
	import type { EditorState } from '../editor.svelte.ts';
	import type { SiteIcons } from '../site-icons.ts';
	import type { TrialWriter } from '../guest.ts';
	import type { Copy } from '#lib/home/iterations/edit-draft.ts';
	import { publishFragment, publishReturn } from '../publish-intent.ts';
	let {
		ed,
		guest,
		icons,
		preparing,
		buffered,
		oncancelDiscard,
		open = $bindable(false)
	}: {
		ed: EditorState;
		icons: SiteIcons;
		preparing: boolean;
		buffered: boolean;
		oncancelDiscard: () => void;
		guest: { failed: boolean; writer: TrialWriter };
		open?: boolean;
	} = $props();
	let status = $state<'pending' | 'saved' | 'failed'>('pending');
	let conflict = $state(false);
	let confirming = $state(false);
	let confirmed = $state.raw<EditorState['doc']>();
	let unread = $state(untrack(() => guest.failed));
	let checking = $state(false);
	const retryLabel = $derived(unread ? 'Retry reading' : 'Retry saving');
	async function retry() {
		if (checking) return;
		checking = true;
		try {
			// With a failed startup read the writer expects an empty store. Never adopt
			// another draft's revision: the pending write must still compare atomically.
			if (!(await guest.writer.check())) {
				conflict = true;
				open = true;
			} else unread = false;
		} catch {
			unread = true;
		} finally {
			checking = false;
		}
	}
	let leaving = false;
	export function canDiscard() {
		return status === 'saved' && !conflict && !buffered;
	}
	export function switchProblem() {
		if (conflict) return 'Another tab changed the draft. Nothing was replaced.';
		if (status === 'failed') return 'Go back to your draft and retry saving before switching.';
		if (!canDiscard()) return 'Saving your draft…';
	}
	export async function replace(copy: Copy, current: () => boolean, blank: boolean) {
		const allowed = () => current() && canDiscard() && !user.pending && !user.isLoggedIn;
		if (!allowed()) return;
		if (await guest.writer.replace(copy, allowed)) {
			count(blank ? 'start_blank' : 'start_template');
			return reload();
		}
		if (allowed()) conflict = true;
	}
	export function confirmDiscard() {
		if (canDiscard()) {
			confirmed = ed.doc;
			confirming = true;
		}
	}
	$effect(() => {
		if (conflict) return;
		const doc = ed.doc;
		if (preparing || checking) {
			status = 'pending';
			return;
		}
		if (unread) {
			status = 'failed';
			return;
		}
		status = 'pending';
		let active = true;
		void guest.writer
			.write(doc, icons.bytes(doc.site.value))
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
		if (!canDiscard() || confirmed !== ed.doc) return;
		try {
			if (await guest.writer.discard()) return reload();
			confirming = false;
			conflict = true;
			open = true;
		} catch {
			ed.say('Could not remove the draft.');
		}
	}
	let trigger = $state<HTMLButtonElement | null>(null);
	let continuing = $state(false);
	$effect(() => {
		if (
			open &&
			!user.did &&
			!ed.projects &&
			!buffered &&
			status === 'saved' &&
			!conflict &&
			!continuing
		)
			void continueToEditor();
	});
	async function continueToEditor() {
		if (ed.projects || status !== 'saved' || buffered || conflict || continuing) return;
		continuing = true;
		const revision = guest.writer.revision;
		// The draft may have changed elsewhere even if we haven't typed since opening it.
		try {
			if (!(await guest.writer.check())) {
				conflict = true;
				return;
			}
		} catch {
			unread = true;
			return;
		} finally {
			continuing = false;
		}
		if (!open || status !== 'saved' || conflict || buffered || guest.writer.revision !== revision)
			return;
		open = false;
		if (user.did) {
			const returned = new URL(publishReturn(revision), location.origin);
			window.location.assign(
				`/${user.did}/edit${publishFragment(returned.searchParams, user.did)}`
			);
		} else {
			// Loading disabled the trigger. Restore it before Kit captures return focus.
			await tick();
			if (!trigger?.isConnected) return;
			trigger.focus({ preventScroll: true });
			atProtoLoginModalState.show(revision);
		}
	}
</script>

<svelte:window
	onbeforeunload={(event) => {
		if (!leaving && (conflict || status !== 'saved')) event.preventDefault();
	}}
/>
{#if canDiscard() && !preparing && !checking && !unread}
	<span class="text-base-500 dark:text-base-400 text-xs max-md:sr-only">
		Draft saved in this browser
	</span>
{/if}
<Button
	bind:ref={trigger}
	size="sm"
	data-guest-draft={conflict ? 'conflict' : buffered && status !== 'failed' ? 'editing' : status}
	loading={open && !user.did && !conflict && status !== 'failed' && !ed.projects}
	onclick={() => {
		if (!ed.projects) count('publish_intent');
		ed.mapSnapshots.beforePublish();
		open = true;
	}}
>
	{ed.projects ? 'Local draft' : 'Publish'}
</Button>
{#if (conflict || status === 'failed') && !open}<div
		role="alert"
		class="bg-base-900 fixed inset-x-0 top-13 p-2 text-center text-sm text-white"
	>
		{#if conflict}
			{guest.failed ? 'A saved draft was found.' : 'Another tab changed the draft.'} Edits here aren’t
			saved.
			<button type="button" class="cursor-pointer underline" onclick={() => (open = true)}>
				Review
			</button>
		{:else}
			This draft is only in memory. Keep this tab open.
			<button type="button" class="cursor-pointer underline" onclick={retry}>{retryLabel}</button>
		{/if}
	</div>{/if}
{#if user.did || ed.projects || conflict || status === 'failed' || unread}
	<Modal
		bind:open
		title={conflict
			? guest.failed
				? 'Saved draft found'
				: 'Draft changed in another tab'
			: ed.projects
				? 'Local draft only'
				: 'Your local draft'}
		description={conflict
			? 'Edits in this tab aren’t saved. Reloading will discard them and open the latest draft in this browser.'
			: status === 'saved'
				? ed.projects
					? 'This experimental draft stays in this browser. It can’t be published.'
					: undefined
				: status === 'pending'
					? 'Saving your draft in this browser…'
					: unread
						? 'We couldn’t read the saved draft. Keep this tab open.'
						: 'We couldn’t save this draft locally. Don’t leave this tab yet.'}
	>
		<div class="grid gap-4">
			{#if conflict}
				<Button variant="secondary" data-autofocus onclick={() => (open = false)}>
					Stay in this tab
				</Button>
				<Button onclick={reload}>Reload latest</Button>
			{:else if status === 'failed'}
				<Button onclick={retry}>{retryLabel}</Button>
			{:else if !ed.projects}
				<Button disabled={status !== 'saved' || buffered || continuing} onclick={continueToEditor}>
					Open my editor
				</Button>
			{/if}
		</div>
	</Modal>
{/if}
<Modal
	bind:open={confirming}
	onCloseAutoFocus={(event) => {
		event.preventDefault();
		if (!open) oncancelDiscard();
	}}
	title="Discard this draft?"
	description="This deletes the pages and images in this browser’s guest draft. It can’t be undone. Published sites won’t change."
>
	<div class="flex justify-end gap-2">
		<Button variant="secondary" data-autofocus onclick={() => (confirming = false)}>
			Keep draft
		</Button><Button
			class="red"
			disabled={!canDiscard() || confirmed !== ed.doc}
			onclick={startOver}
		>
			Discard draft
		</Button>
	</div>
</Modal>
