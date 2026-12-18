<script lang="ts">
	import { Button, Input, Label, Modal } from '@atmo-dev/kit';
	import { toUri } from '@atmo-dev/kit/page';
	import { buttonAddress } from '../button-address.ts';
	import { contactAddress } from '../add-search.ts';
	import { pasteAddresses, socialBatch } from '../social.ts';
	import { maxPastedLinks } from '../paste-links.ts';
	import { MediaQuery } from 'svelte/reactivity';
	import { untrack } from 'svelte';
	import { detectPlatform, platformsData } from '../../page/platforms.ts';
	import Sheet from './Sheet.svelte';
	import WebTilePicker from './WebTilePicker.svelte';
	import Destination from './Destination.svelte';
	import { linkedPage } from '../destination.ts';
	import type { EditorState } from '../editor.svelte.ts';
	const phone = new MediaQuery('(width < 48rem)', false);
	const Dialog = $derived(phone.current ? Sheet : Modal);
	let {
		ed,
		button,
		social,
		bigIcon = false,
		feed = false,
		tile = false,
		initial = '',
		onadd,
		onswitch,
		oncancel
	}: {
		/** Offers the site's pages too. */
		ed?: EditorState;
		button: boolean;
		social: boolean;
		bigIcon?: boolean;
		feed?: boolean;
		tile?: boolean;
		/** The address the field starts with. */
		initial?: string;
		onadd: (settings: Record<string, string>) => void;
		onswitch?: () => void;
		oncancel: () => void;
	} = $props();
	const id = $props.id();
	let address = $state(untrack(() => initial));
	let title = $state('');
	const page = $derived(ed && !social && !feed ? linkedPage(ed, address) : undefined);
	let uri = $derived(page ? page.uri : button ? buttonAddress(address) : toUri(address.trim()));
	// toUri would turn a bare mailbox into https://user@example.com: only a Button can hold one.
	const contact = $derived(!button && !social && !feed ? contactAddress(address) : null);
	let href = $derived(contact || (feed && !uri?.match(/^https?:\/\//)) ? undefined : uri);
	const batch = $derived(social ? socialBatch(address) : undefined);
	const platform = $derived(
		bigIcon && batch && 'links' in batch && batch.links.length === 1
			? detectPlatform(batch.links[0].href)
			: null
	);
	const unsupported = $derived(bigIcon && !!href && !platform);
	let invalid = $state(false);
	function submit(event: SubmitEvent) {
		event.preventDefault();
		if (social && !bigIcon && batch && 'links' in batch) return onadd({ href: address });
		if ((batch && 'error' in batch) || !href || unsupported) {
			invalid = true;
			return;
		}
		if (platform) return onadd({ href, platform, color: platformsData[platform].hex });
		const text = title.trim();
		const fallback = page?.title ?? href;
		onadd(
			button
				? { href, text: text || fallback }
				: text || page
					? { href, title: text || fallback }
					: { href }
		);
	}
</script>

<Dialog
	class={tile ? 'sm:max-w-2xl' : undefined}
	bind:open={
		() => true,
		(open) => {
			if (!open) oncancel();
		}
	}
	title={tile
		? 'Add a WebTile'
		: feed
			? 'Add an RSS feed'
			: bigIcon
				? 'Add a big social icon'
				: social
					? 'Add a social link'
					: button
						? 'Add a button'
						: 'Add a link'}
>
	{#if tile}<WebTilePicker choose={onadd} />{:else}
		<form class="grid gap-4" onsubmit={submit}>
			<div class="grid gap-1.5">
				{#if ed && !social && !feed}<Destination
						{ed}
						{button}
						autofocus
						bind:address
						invalid={invalid && !href}
					/>{:else}<Label for={`${id}-href`}>
						{button ? 'URL, email or phone (+ country code)' : 'URL'}
					</Label>
					<Input
						id={`${id}-href`}
						inputmode={button ? 'text' : 'url'}
						data-autofocus
						autocomplete="off"
						autocapitalize="off"
						placeholder={feed ? 'example.com/feed.xml' : social ? 'github.com/you' : 'example.com'}
						onpaste={social ? pasteAddresses : undefined}
						bind:value={address}
						aria-invalid={!!contact ||
							(invalid && (batch ? 'error' in batch || unsupported : !href))}
					/>{/if}
				{#if social && batch && 'error' in batch && invalid}<p
						role="alert"
						class="text-sm text-red-600 dark:text-red-400"
					>
						{batch.error}
					</p>
				{:else if bigIcon && batch && 'links' in batch && batch.links.length > 1}<p class="text-sm">
						Use Social icons to keep all {batch.links.length} links together.
					</p>
				{:else if (invalid || address.trim()) && unsupported}<p
						role="alert"
						class="text-sm text-red-600 dark:text-red-400"
					>
						Use a supported profile URL, like github.com/you.
					</p>
				{:else if social && batch && 'links' in batch}<p
						aria-live="polite"
						class="text-base-500 text-sm"
					>
						{batch.links.map((link) => platformsData[link.platform]?.title ?? 'Link').join(' · ')}
					</p>
				{:else if social && !bigIcon && !invalid}<p class="text-base-500 text-sm">
						Paste up to {maxPastedLinks} links at once.
					</p>
				{:else if contact}<p role="alert" class="text-sm text-red-600 dark:text-red-400">
						Add a Button for an email address or phone number.
					</p>
				{:else if invalid && !href}<p role="alert" class="text-sm text-red-600 dark:text-red-400">
						Enter a valid address, like example.com.
					</p>{/if}
			</div>
			{#if !social && !feed}<div class="grid gap-1.5">
					<Label for={`${id}-title`}>{button ? 'Button text' : 'Title'} (optional)</Label>
					<Input id={`${id}-title`} placeholder="My portfolio" maxlength={300} bind:value={title} />
				</div>{/if}
			<div class="flex flex-wrap justify-end gap-2">
				{#if onswitch && batch && 'links' in batch && (bigIcon || (batch.links.length === 1 && batch.links[0].platform !== 'link'))}<Button
						variant="ghost"
						type="button"
						class="mr-auto"
						onclick={() => {
							invalid = false;
							onswitch?.();
						}}
					>
						{bigIcon ? 'Use Social icons' : 'Use big icon'}
					</Button>{/if}
				<Button variant="ghost" type="button" onclick={oncancel}>Cancel</Button><Button
					type="submit"
				>
					{feed
						? 'Add feed'
						: button
							? 'Add button'
							: batch && 'links' in batch && batch.links.length > 1 && !bigIcon
								? `Add ${batch.links.length} links`
								: 'Add link'}
				</Button>
			</div>
		</form>
	{/if}
</Dialog>
