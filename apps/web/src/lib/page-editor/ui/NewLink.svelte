<script lang="ts">
	import { Button, Input, Label, Modal } from '@atmo-dev/kit';
	import { toUri } from '@atmo-dev/kit/page';
	import { MediaQuery } from 'svelte/reactivity';
	import Sheet from './Sheet.svelte';
	import WebTilePicker from './WebTilePicker.svelte';
	const phone = new MediaQuery('(width < 48rem)', false);
	const Dialog = $derived(phone.current ? Sheet : Modal);
	let {
		button,
		social,
		feed = false,
		tile = false,
		onadd,
		oncancel
	}: {
		button: boolean;
		social: boolean;
		feed?: boolean;
		tile?: boolean;
		onadd: (settings: Record<string, string>) => void;
		oncancel: () => void;
	} = $props();
	const id = $props.id();
	let address = $state('');
	let title = $state('');
	let uri = $derived(toUri(address.trim()));
	let href = $derived(feed && !uri?.match(/^https?:\/\//) ? undefined : uri);
	let invalid = $state(false);
	function submit(event: SubmitEvent) {
		event.preventDefault();
		if (!href) {
			invalid = true;
			return;
		}
		const text = title.trim();
		onadd(button ? { href, text: text || href } : text ? { href, title: text } : { href });
	}
</script>

<Dialog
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
			: social
				? 'Add a social link'
				: button
					? 'Add a button'
					: 'Add a link'}
>
	{#if tile}<WebTilePicker choose={onadd} />{:else}
		<form class="grid gap-4" onsubmit={submit}>
			<div class="grid gap-1.5">
				<Label for={`${id}-href`}>URL</Label>
				<Input
					id={`${id}-href`}
					inputmode="url"
					data-autofocus
					autocomplete="off"
					autocapitalize="off"
					placeholder={feed ? 'example.com/feed.xml' : social ? 'github.com/you' : 'example.com'}
					bind:value={address}
					aria-invalid={invalid && !href}
				/>
				{#if invalid && !href}<p role="alert" class="text-sm text-red-600 dark:text-red-400">
						Enter a valid address, like example.com.
					</p>{/if}
			</div>
			{#if !social && !feed}<div class="grid gap-1.5">
					<Label for={`${id}-title`}>{button ? 'Button text' : 'Title'} (optional)</Label>
					<Input id={`${id}-title`} placeholder="My portfolio" maxlength={300} bind:value={title} />
				</div>{/if}
			<div class="flex justify-end gap-2">
				<Button variant="ghost" type="button" onclick={oncancel}>Cancel</Button><Button
					type="submit"
				>
					{feed ? 'Add feed' : button ? 'Add button' : 'Add link'}
				</Button>
			</div>
		</form>
	{/if}
</Dialog>
