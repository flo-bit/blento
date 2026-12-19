<script lang="ts">
	import { Button, Input, Label } from '@atmo-dev/kit';
	import ActionRow from './ActionRow.svelte';
	import Skeleton from './Skeleton.svelte';
	import { onMount, untrack } from 'svelte';
	import { grainAddress, type GrainAddress } from '#lib/page/cards/grain/grain.ts';
	import type { EditorState } from '../editor.svelte.ts';
	let {
		ed,
		current,
		initial = '',
		choose,
		cancel
	}: {
		ed: EditorState;
		current?: string;
		initial?: string;
		choose: (address: GrainAddress) => void;
		cancel?: () => void;
	} = $props();
	const id = $props.id();
	let options = $state<(GrainAddress & { name: string })[]>();
	let failed = $state(false);
	let input = $state(untrack(() => initial));
	let invalid = $state(false);
	const address = $derived(grainAddress(input));
	async function load() {
		failed = false;
		try {
			options = await ed.grainGalleries?.();
		} catch {
			failed = true;
		}
	}
	onMount(() => {
		if (ed.grainGalleries) void load();
	});
</script>

<form
	class="grid min-w-0 gap-3"
	onsubmit={(e) => {
		e.preventDefault();
		if (address) choose(address);
		else invalid = true;
	}}
>
	{#if ed.grainGalleries}
		{#if failed}
			<div class="text-sm" role="status">
				Couldn’t load your galleries. <Button
					type="button"
					size="sm"
					variant="ghost"
					onclick={load}
				>
					Retry
				</Button>
			</div>
		{:else if !options}<Skeleton rows={2} label="Loading your galleries" />
		{:else if !options.length}<p class="text-sm">No Grain galleries found.</p>
		{:else}
			<div class="grid min-w-0 gap-0.5">
				<p class="text-base-500 px-2 text-xs">Your Grain galleries</p>
				{#each options as option, i (i)}
					{#if option.galleryUri !== current}<ActionRow
							label={option.name}
							onclick={() => choose(option)}
						/>{/if}
				{/each}
			</div>
		{/if}
	{:else}<p class="text-sm">Sign in to choose from your Grain galleries, or paste a link.</p>{/if}
	<div class="grid min-w-0 gap-1.5">
		<Label for={`${id}-url`}>Grain gallery link</Label>
		<Input
			id={`${id}-url`}
			inputmode="url"
			autocomplete="off"
			autocapitalize="off"
			placeholder="https://grain.social/profile/…"
			bind:value={input}
			oninput={() => (invalid = false)}
			aria-invalid={invalid && !address}
		/>
		{#if invalid && !address}<p role="alert" class="text-sm">
				Enter a grain.social gallery link.
			</p>{/if}
	</div>
	<div class="flex flex-wrap justify-end gap-2">
		{#if cancel}<Button variant="ghost" type="button" onclick={cancel}>Cancel</Button>{/if}
		<Button type="submit" disabled={!!current && address?.galleryUri === current}>
			{current ? 'Change gallery' : 'Link gallery'}
		</Button>
	</div>
</form>
