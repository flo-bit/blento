<script lang="ts">
	import { tick } from 'svelte';
	import { Button, Icon, Modal } from '@atmo-dev/kit';
	import { ChevronRight, Globe, Image } from '@sketchyicons/svelte';
	import { count } from '#lib/product.ts';
	import ShareLink, { shareDialog } from '#lib/components/qr/ShareLink.svelte';
	import type { PublishedWebsite } from '#lib/components/qr/website.ts';
	import { subdomainRoot } from '#lib/subdomains/host.ts';
	import { nameProblem, suggestName } from '#lib/subdomains/rules.ts';
	import type { EditorState } from '../editor.svelte.ts';
	import ShareCards from './ShareCards.svelte';

	let {
		ed,
		website,
		href,
		defaultHref,
		replacesBlento,
		handle,
		name,
		bio,
		avatar,
		favicon,
		openGraphImage,
		pageImage,
		chooseImage,
		preparing,
		pictureError,
		blocked,
		onaddress,
		addressOpen,
		onclose
	}: {
		ed: EditorState;
		website: PublishedWebsite;
		href: string;
		defaultHref: string;
		replacesBlento: boolean;
		handle: string;
		name: string;
		bio: string;
		avatar?: string;
		favicon?: string;
		openGraphImage?: string;
		pageImage?: string;
		chooseImage: (key: 'favicon' | 'openGraphImage') => void;
		preparing: boolean;
		pictureError: string;
		blocked: boolean;
		onaddress?: () => void;
		addressOpen: boolean;
		onclose: () => void;
	} = $props();
	let dialog = $state<HTMLElement | null>(null);
	let images = $state(false);
	let success = $state<{ details: string }>();
	let error = $state('');
	const busy = $derived(ed.publish === 'saving' || ed.snap.saving);
	const claimed = $derived(href !== defaultHref);
	const suggestion = $derived(nameProblem(suggestName(handle)) ? '' : suggestName(handle));
	const display = (url: string) => url.replace(/^https?:\/\//, '').replace(/\/$/, '');

	async function publish() {
		if (busy || preparing || blocked || !ed.unpublished || success) return;
		error = '';
		success = await ed.save();
		if (!success) {
			// A failed generation check never entered Kit. Don't replay an old error.
			if (ed.draftDiscarded || ed.note) return onclose();
			const failure = ed.snap.lastSave?.error;
			// If site/self landed before a deletion failed, the site is live.
			// Return to the normal update retry, not another first-publish review.
			if (!ed.unpublished || !failure || failure.kind === 'conflict') return onclose();
			error = failure.message;
			return;
		}
		await tick();
		const heading = dialog?.querySelector('h2');
		heading?.focus();
		if (!matchMedia('(prefers-reduced-motion: reduce)').matches) {
			heading?.animate(
				[
					{ opacity: 0.4, transform: 'translateY(6px) scale(.96)', transformOrigin: 'left center' },
					{ opacity: 1, transform: 'none', transformOrigin: 'left center' }
				],
				{ duration: 460, easing: 'cubic-bezier(.16, 1, .3, 1)' }
			);
		}
	}
</script>

<Modal
	bind:ref={dialog}
	onOpenAutoFocus={(event) => {
		const title = dialog?.querySelector('h2');
		if (title) {
			event.preventDefault();
			title.focus();
		}
	}}
	bind:open={
		() => !addressOpen,
		(value) => {
			if (!value && !busy && !preparing) onclose();
		}
	}
	dismissible={!busy && !preparing}
	title={success ? 'Your site is live!' : 'Ready to publish?'}
	class="[&_h2]:font-hand max-w-[26rem] p-4 sm:p-6 [&_h2]:text-3xl [&_h2]:font-bold [&>header]:mb-4 {shareDialog}"
>
	<div class="grid min-w-0 grid-cols-1 gap-4 text-sm">
		{#if success}
			{#if success.details}<p role="status">{success.details}</p>{/if}
			<ShareLink {href} {website} showView editor onshare={count} />
		{:else}
			<div class="border-base-200 dark:border-base-800 overflow-hidden rounded-xl border">
				{#if pageImage || openGraphImage}
					<img
						class="aspect-[1.91] w-full object-cover"
						src={pageImage || openGraphImage}
						alt="Link preview"
					/>
				{:else}
					<ShareCards {ed}>
						{#snippet fallback()}
							<div
								class="grid size-full content-center justify-items-center gap-1 px-5 text-center"
							>
								{#if avatar}<img
										class="mb-1 size-14 rounded-full object-cover"
										src={avatar}
										alt=""
									/>{/if}
								<p class="max-w-full truncate text-xl font-semibold">{name}</p>
								{#if bio}<p
										class="text-base-600 dark:text-base-400 line-clamp-2 text-xs wrap-anywhere"
									>
										{bio}
									</p>{/if}
							</div>
						{/snippet}
					</ShareCards>
				{/if}
				<div class="flex items-center gap-2 px-3 py-2.5">
					{#if favicon || avatar}<img
							class="size-5 shrink-0 rounded-sm object-contain"
							src={favicon || avatar}
							alt="Site icon"
						/>
					{:else}<Icon img={Globe} size={17} />{/if}
					<bdi class="min-w-0 text-[.8125rem] font-medium wrap-anywhere select-all">
						{display(href)}
					</bdi>
				</div>
			</div>
			<div class="grid min-w-0 grid-cols-1 gap-1">
				{#if onaddress}
					<Button
						variant="ghost"
						class="min-h-12 justify-start px-1 text-left"
						disabled={busy || preparing}
						onclick={onaddress}
					>
						<Icon img={Globe} size={18} />
						<span class="text-base-950 dark:text-base-50 min-w-0 flex-1">
							{claimed ? 'Manage address' : 'Choose a free address'}
							{#if claimed || suggestion}<span
									class="text-base-500 dark:text-base-400 block truncate text-xs font-normal"
								>
									{claimed
										? `Also at ${display(defaultHref)}`
										: `Try ${suggestion}.${subdomainRoot()}`}
								</span>{/if}
						</span>
						<Icon img={ChevronRight} size={16} />
					</Button>
				{/if}
				<Button
					variant="ghost"
					class="min-h-11 justify-start px-1 text-left"
					aria-expanded={images}
					disabled={busy || preparing}
					onclick={() => (images = !images)}
				>
					<Icon img={Image} size={18} /><span class="text-base-950 dark:text-base-50 flex-1">
						Site icon and link preview
					</span>
					<Icon img={ChevronRight} size={16} class={images ? 'rotate-90' : ''} />
				</Button>
				{#if images}
					{#each pageImage ? ['favicon'] : ['favicon', 'openGraphImage'] as key (key)}
						{@const icon = key === 'favicon'}
						{@const label = icon ? 'Site icon' : 'Link preview'}
						{@const custom = icon ? favicon : openGraphImage}
						<div class="flex flex-wrap items-center gap-1 py-1 pl-1">
							<span class="flex-1 text-xs">{label}</span>
							{#if custom}<Button
									size="sm"
									variant="ghost"
									aria-label="Reset {label}"
									disabled={busy || preparing}
									onclick={() => ed.setSharingImage(icon ? 'favicon' : 'openGraphImage')}
								>
									Reset
								</Button>{/if}
							<Button
								size="sm"
								variant="secondary"
								aria-label="Choose {label}"
								disabled={busy || preparing}
								onclick={() => chooseImage(icon ? 'favicon' : 'openGraphImage')}
							>
								{custom ? 'Replace' : 'Upload'}
							</Button>
						</div>
					{/each}
				{/if}
				{#if preparing}<p role="status">Preparing image…</p>{/if}
				{#if pictureError}<p role="alert">{pictureError}</p>{/if}
			</div>
			{#if replacesBlento}
				<p class="text-sm">
					After you publish, atmo.page will show this site instead of your Blento. Your original
					Blento won’t change.
				</p>
			{/if}
			{#if ed.partialPublish}<p role="alert">{ed.partialMessage}</p>{/if}
			{#if blocked}<p role="alert">Review your draft before publishing.</p>{:else if error}<p
					role="alert"
				>
					{error}
				</p>{/if}
			<div class="grid gap-1">
				<Button
					size="lg"
					class="min-h-12 text-base"
					loading={busy}
					disabled={preparing || blocked}
					onclick={publish}
				>
					{busy ? 'Publishing…' : error ? 'Try again' : 'Publish'}
				</Button>
				<Button variant="ghost" disabled={busy || preparing} onclick={onclose}>
					{ed.preview ? 'Back to preview' : 'Back to editing'}
				</Button>
			</div>
		{/if}
	</div>
</Modal>
