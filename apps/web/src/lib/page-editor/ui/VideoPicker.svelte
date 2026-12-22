<script lang="ts">
	import { untrack } from 'svelte';
	import { Button, Input } from '@atmo-dev/kit';
	import type { PageNode } from '@atmo-dev/kit/page';
	import type { Item } from '#lib/types.ts';
	import VideoUpload from '#lib/cards/media/VideoCard/CreateVideoCardModal.svelte';
	import { youtubeChannel } from '#lib/page/youtube-channel.ts';
	import type { Feed } from '#lib/page/feed.ts';
	import ChannelChoices from './ChannelChoices.svelte';
	import { videoSource } from '#lib/page/video-link.ts';
	import { elementOf, type Element } from '../registry.ts';
	import type { EditorState } from '../editor.svelte.ts';

	let {
		ed,
		node,
		onpick,
		livestream,
		initial,
		grouped,
		onfeed,
		onclose
	}: {
		ed: EditorState;
		node?: PageNode;
		initial?: string;
		grouped?: boolean;
		onfeed?: (feed: Feed) => void;
		livestream?: Element;
		onpick?: (element: Element, settings?: Record<string, unknown>) => void;
		onclose: () => void;
	} = $props();
	const original = untrack(() => node);
	let address = $state(untrack(() => initial ?? ''));
	const channel = $derived(youtubeChannel(address));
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
			if (channel) return;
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
		{#if channel}
			{#if onfeed}{#key address}<ChannelChoices {channel} {grouped} {onfeed} />{/key}
			{:else}<p class="text-sm">Use Add to show a channel. Choose a single video here.</p>{/if}
		{:else}
			<p class="text-base-500 text-sm">
				{source?.cardType === 'link'
					? 'Opens on Vimeo.'
					: source?.cardType === 'blueskyPost'
						? 'Shows the Bluesky post, including its video if available.'
						: onfeed
							? 'YouTube video or channel, Vimeo or a Bluesky video post'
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
			{#if livestream && !address.trim()}
				<Button
					type="button"
					variant="secondary"
					onclick={() => livestream && onpick?.(livestream)}
				>
					Latest livestream
				</Button>
			{/if}
		{/if}
	</form>
{/if}
{#if error}<p class="mt-2 text-sm" role="alert">{error}</p>{/if}
