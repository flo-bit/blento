<script lang="ts">
	import { Avatar, Button, Menu, MenuItem, MenuSeparator, Modal } from '@atmo-dev/kit';
	import {
		ChartColumn,
		ExternalLink,
		LogOut,
		RotateCcw,
		Share2,
		UserRound
	} from '@sketchyicons/svelte';
	import type { PageDocument } from '@atmo-dev/kit/page-editor/core';
	import { count } from '#lib/product.ts';
	import ShareLink, { shareDialog } from '#lib/components/qr/ShareLink.svelte';
	import type { PublishedWebsite } from '#lib/components/qr/website.ts';
	import { editorViews } from '#lib/website/analytics/analytics.remote.ts';
	import type { EditorState } from '../editor.svelte.ts';
	import DeleteWebsite from './DeleteWebsite.svelte';

	let {
		ed,
		website,
		handle,
		avatar,
		href,
		write,
		preparing,
		draftConflict,
		discard,
		active = $bindable(false),
		leaving = $bindable(false)
	}: {
		ed: EditorState;
		website: PublishedWebsite;
		handle: string;
		avatar?: string;
		href: string;
		write: boolean;
		preparing: boolean;
		draftConflict: boolean;
		discard?: (reviewed: PageDocument) => Promise<string | undefined>;
		active?: boolean;
		leaving?: boolean;
	} = $props();
	let menu = $state(false);
	let triggerButton = $state<HTMLButtonElement>();
	let stats = $state.raw<ReturnType<typeof editorViews>>();
	let dialog = $state<
		| 'Share website'
		| 'Account settings'
		| 'Analytics'
		| 'Sign out'
		| 'Discard unpublished changes?'
		| 'Delete website'
		| 'Website deleted'
	>();
	let reviewed = $state.raw<PageDocument>();
	let busy = $state(false);
	let error = $state('');
	const identity = $derived(handle && handle !== 'handle.invalid' ? `@${handle}` : ed.did);
	const published = $derived(ed.doc.site.cid !== null || ed.doc.origin === 'legacy');
	const pending = $derived(preparing || ed.publish === 'saving' || ed.snap.saving);
	const changed = $derived(
		ed.snap.dirty ||
			ed.mapSnapshots.pending ||
			draftConflict ||
			ed.stale.length > 0 ||
			ed.partialPublish ||
			ed.doc.tasks.some((task) => task.kind === 'uploadImage')
	);
	const canDiscard = $derived(!!discard && ed.hasDiscardableChanges && !draftConflict);
	const windows = [
		['day', 'Last 24 hours'],
		['week', 'Last 7 days'],
		['month', 'Last 30 days']
	] as const;
	$effect(() => {
		active = menu || !!dialog;
	});

	function close() {
		if (busy) return;
		if (dialog === 'Website deleted') {
			window.location.replace('/');
			return;
		}
		dialog = undefined;
		reviewed = undefined;
		error = '';
	}

	async function confirmDiscard() {
		if (busy || !reviewed || !discard) return;
		busy = true;
		error = (await discard(reviewed)) ?? '';
		busy = false;
	}

	async function signOut(confirmed = false) {
		if (busy || pending) return;
		dialog = 'Sign out';
		if (changed && !confirmed) return;
		busy = true;
		error = '';
		const before = ed.doc;
		try {
			await ed.core.drafts.flush();
			if (pending || ed.doc !== before || (changed && !confirmed)) return;
			const session = await fetch('/api/session', {
				method: 'DELETE',
				headers: { 'x-expected-did': ed.did },
				redirect: 'error'
			});
			if (session.status === 409) {
				error = 'Your sign-in changed. Check the account in another tab.';
				return;
			}
			if (!session.ok || (await session.json()).ok !== true) throw new Error('Sign-out failed');
			leaving = true;
			window.location.replace('/');
		} catch {
			leaving = false;
			error = 'Could not sign out. Please try again.';
		} finally {
			busy = leaving;
		}
	}
</script>

<Menu
	label="Account"
	align="start"
	class="max-h-[calc(100dvh-5rem)] {canDiscard ? 'w-72' : 'w-60'} overflow-y-auto"
	bind:open={menu}
	onCloseAutoFocus={(event) => {
		if (dialog) event.preventDefault();
	}}
>
	{#snippet trigger({ props })}
		<button
			{...props}
			bind:this={triggerButton}
			type="button"
			aria-label="Account menu"
			class="hover:bg-base-100 dark:hover:bg-base-800 focus-visible:outline-accent-500 grid size-10 shrink-0 cursor-pointer place-items-center rounded-full max-[370px]:size-8"
		>
			<Avatar name={identity.replace(/^@/, '')} src={avatar} size={28} aria-hidden="true" />
		</button>
	{/snippet}
	<p class="px-3 py-2 text-sm font-medium [overflow-wrap:anywhere]">{identity}</p>
	<MenuSeparator />
	{#if published}
		<MenuItem icon={ExternalLink} {href} target="_blank">View website</MenuItem>
		<MenuItem icon={Share2} onselect={() => (dialog = 'Share website')}>Share website</MenuItem>
		{#if canDiscard}
			<MenuItem
				icon={RotateCcw}
				disabled={pending}
				onselect={() => {
					reviewed = ed.doc;
					dialog = 'Discard unpublished changes?';
				}}
			>
				Discard unpublished changes…
			</MenuItem>
		{/if}
	{/if}
	<MenuItem
		icon={ChartColumn}
		onselect={() => {
			stats = editorViews(ed.did);
			dialog = 'Analytics';
		}}
	>
		Analytics
	</MenuItem>
	<MenuItem icon={UserRound} onselect={() => (dialog = 'Account settings')}>
		Account settings
	</MenuItem>
	<MenuSeparator />
	<MenuItem icon={LogOut} disabled={pending} onselect={() => void signOut()}>Sign out</MenuItem>
</Menu>

<Modal
	title={dialog ?? 'Account'}
	class="max-w-md p-5 sm:p-6 {dialog === 'Share website' ? shareDialog : ''}"
	dismissible={!busy}
	onCloseAutoFocus={(event) => {
		event.preventDefault();
		triggerButton?.focus({ preventScroll: true });
	}}
	bind:open={
		() => !!dialog,
		(value) => {
			if (!value) close();
		}
	}
>
	<div class="grid min-w-0 gap-4 text-sm leading-relaxed [overflow-wrap:anywhere]">
		{#if dialog === 'Share website' && published}
			{#key href}<ShareLink {href} {website} editor onshare={count} />{/key}
		{:else if dialog === 'Analytics' && stats}
			{#await stats}
				<p role="status">Loading page views…</p>
			{:then views}
				{#if views.available}
					<p>Page views across your website</p>
					<dl class="divide-base-200 dark:divide-base-700 divide-y">
						{#each windows as [key, label] (key)}
							<div class="flex items-center justify-between gap-2 py-2">
								<dt>{label}</dt>
								<dd class="text-xl font-medium tabular-nums">{views[key].toLocaleString()}</dd>
							</div>
						{/each}
					</dl>
				{:else}<p>Analytics aren’t available right now.</p>{/if}
			{:catch}<p role="alert">Couldn’t load your page views. Try again later.</p>{/await}
		{:else if dialog === 'Account settings'}
			<div class="flex items-center gap-3">
				<Avatar name={identity.replace(/^@/, '')} src={avatar} size={44} aria-hidden="true" />
				<div class="min-w-0">
					<p class="font-medium">{identity}</p>
					{#if identity !== ed.did}<p class="text-base-600 dark:text-base-400 text-xs select-all">
							{ed.did}
						</p>{/if}
				</div>
			</div>
			{#if write && published}
				<div class="border-base-200 dark:border-base-700 border-t pt-4">
					<Button
						variant="secondary"
						size="sm"
						class="text-red-700 dark:text-red-400"
						disabled={pending}
						onclick={() => (dialog = 'Delete website')}
					>
						Delete website
					</Button>
				</div>
			{/if}
		{:else if dialog === 'Discard unpublished changes?'}
			<p>
				Remove all unpublished edits for <strong>{identity}</strong> from this browser, including changes
				to every page, site settings and local media? This can’t be undone.
			</p>
			<p>The editor will reopen the latest published version. Your live website won’t change.</p>
			{#if error}<p role="alert">{error}</p>
			{:else if !canDiscard || reviewed !== ed.doc}<p role="alert">
					The draft changed. Check your edits and try again.
				</p>{/if}
			<div class="flex flex-wrap justify-end gap-2">
				<Button variant="secondary" data-autofocus disabled={busy} onclick={close}>Cancel</Button>
				<Button
					class="bg-red-700 text-white hover:bg-red-800 dark:bg-red-700 dark:text-white dark:hover:bg-red-800"
					loading={busy}
					disabled={busy || pending || !canDiscard || reviewed !== ed.doc}
					onclick={confirmDiscard}
				>
					Discard changes
				</Button>
			</div>
		{:else if dialog === 'Delete website'}
			<DeleteWebsite
				{ed}
				{identity}
				blocked={pending || changed || !write}
				bind:busy
				oncancel={close}
				ondeleted={() => (dialog = 'Website deleted')}
			/>
		{:else if dialog === 'Website deleted'}
			<p>
				Your account and domain registrations are unchanged. Cached copies may still appear for a
				while.
			</p>
			<Button onclick={close}>Done</Button>
		{:else if dialog === 'Sign out'}
			{#if changed}
				<p>
					{draftConflict ? 'Another tab changed this draft.' : 'You have unpublished changes.'} Copy anything
					you need before signing out. Edits and uploads kept only in this tab will be lost.
				</p>
				<p>Signing out won’t remove drafts saved in this browser.</p>
			{:else}<p>Signing out of {identity}.</p>{/if}
			{#if error}<p role="alert">{error}</p>{/if}
			<div class="flex flex-wrap justify-end gap-2">
				<Button variant="secondary" data-autofocus disabled={busy} onclick={close}>Cancel</Button>
				<Button disabled={pending || busy} loading={busy} onclick={() => void signOut(true)}>
					Sign out
				</Button>
			</div>
		{/if}
	</div>
</Modal>
