<script lang="ts">
	// Where a button, link or image goes: an address, or a page of this site by record.
	import { Input, Select, ToggleGroup, ToggleGroupItem } from '@atmo-dev/kit';
	import type { EditorState } from '../editor.svelte.ts';
	import { isPageLink, pageChoices } from '../destination.ts';

	let {
		ed,
		address = $bindable(''),
		button = false,
		invalid = false,
		autofocus = false,
		placeholder = 'example.com',
		onchange
	}: {
		ed: EditorState;
		/** What was typed, or the page's AT URI. */
		address?: string;
		/** A button also takes a mailbox or an international number. */
		button?: boolean;
		invalid?: boolean;
		autofocus?: boolean;
		placeholder?: string;
		/** A finished change: a page picked, or the address field left. */
		onchange?: () => void;
	} = $props();
	const id = $props.id();
	const pages = $derived(pageChoices(ed, address));
	let mode = $derived(isPageLink(ed.did, address) ? 'page' : 'web');
	// Switching back restores what was typed.
	let typed = $state('');
	function choose(next: string) {
		if (!next || next === mode) return;
		if (next === 'page') {
			typed = address;
			address = pages[0]?.uri ?? '';
		} else address = typed;
		onchange?.();
	}
</script>

<div class="grid gap-1.5">
	{#if pages.length}
		<ToggleGroup
			aria-label="Link to"
			size="sm"
			class="grid w-full grid-cols-2 p-1"
			bind:value={() => mode, choose}
		>
			<ToggleGroupItem size="sm" value="web">Website</ToggleGroupItem>
			<ToggleGroupItem size="sm" value="page">Page</ToggleGroupItem>
		</ToggleGroup>
	{/if}
	{#if mode === 'page'}
		<Select
			id={`${id}-page`}
			aria-label="Page"
			value={address}
			onchange={(event) => {
				address = event.currentTarget.value;
				onchange?.();
			}}
		>
			{#if !pages.some((page) => page.uri === address)}<option value={address} disabled>
					Missing page
				</option>{/if}
			{#each pages as page (page.uri)}<option value={page.uri}>{page.title}</option>{/each}
		</Select>
	{:else}
		<Input
			id={`${id}-href`}
			aria-label={button ? 'URL, email or phone' : 'URL'}
			inputmode={button ? 'text' : 'url'}
			data-autofocus={autofocus || undefined}
			autocomplete="off"
			autocapitalize="off"
			maxlength={2000}
			{placeholder}
			aria-invalid={invalid}
			bind:value={address}
			onchange={() => onchange?.()}
		/>
		{#if button}<p class="text-base-500 text-xs">Email or phone (+ country code) work too.</p>{/if}
	{/if}
</div>
