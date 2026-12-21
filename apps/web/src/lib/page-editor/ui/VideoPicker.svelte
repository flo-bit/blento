<script lang="ts">
	import { untrack } from 'svelte';
	import { Button, Input } from '@atmo-dev/kit';
	import type { PageNode } from '@atmo-dev/kit/page';
	import type { Item } from '#lib/types.ts';
	import VideoUpload from '#lib/cards/media/VideoCard/CreateVideoCardModal.svelte';
	import { videoSource } from '#lib/page/video-link.ts';
	import { elementOf, type Element } from '../registry.ts';
	import type { EditorState } from '../editor.svelte.ts';

	let {
		ed,
		node,
		onpick,
		onclose
	}: {
		ed: EditorState;
		node?: PageNode;
		onpick?: (element: Element, settings: Record<string, unknown>) => void;
		onclose: () => void;
	} = $props();
	const original = untrack(() => node);
	let address = $state('');
	let error = $state('');
	let upload = $state<Item>();
	const source = $derived(videoSource(address));
	function save(kind: string, settings: Record<string, unknown>) {
		const element = elementOf(kind);
		if (!element || (!original && !ed.fitting.includes(element))) {
			error = 'That video does not fit here.';
			return;
		}
		if (!original) return onpick?.(element, settings);
		error = ed.replaceVideo(original, element, settings) ?? '';
		if (!error) onclose();
	}
</script>

{#if upload}
	<VideoUpload
		inline
		bind:item={upload}
		oncancel={() => (upload = undefined)}
		oncreate={() => save('video', $state.snapshot(upload!.cardData))}
	/>
{:else}
	<form
		class="grid gap-3"
		onsubmit={(e) => {
			e.preventDefault();
			if (source) save(source.cardType, source.settings);
			else error = 'Enter a public YouTube, Vimeo or Bluesky post link.';
		}}
	>
		<Input
			data-autofocus
			aria-label="Public video link"
			placeholder="Paste a public video link"
			inputmode="url"
			autocomplete="off"
			bind:value={address}
			oninput={() => (error = '')}
		/>
		<p class="text-base-500 text-sm">
			{source?.cardType === 'link'
				? 'Opens on Vimeo.'
				: source?.cardType === 'blueskyPost'
					? 'Shows the Bluesky post, including its video if available.'
					: 'YouTube, Vimeo or a Bluesky video post'}
		</p>
		<Button type="submit" disabled={!address.trim()}>
			{original ? 'Change video' : 'Add video'}
		</Button>
		{#if ed.canUploadVideo?.()}
			<Button
				type="button"
				variant="secondary"
				onclick={() => {
					error = '';
					upload = {
						id: 'video',
						x: 0,
						y: 0,
						w: 2,
						h: 2,
						mobileX: 0,
						mobileY: 0,
						mobileW: 4,
						mobileH: 4,
						cardType: 'video',
						cardData: {}
					};
				}}
			>
				Upload video
			</Button>
		{:else}
			<p class="text-base-500 text-center text-xs">
				{ed.ownerPds?.() ? 'Video uploads are unavailable.' : 'Sign in to upload a video.'}
			</p>
		{/if}
	</form>
{/if}
{#if error}<p class="mt-2 text-sm" role="alert">{error}</p>{/if}
