<script lang="ts">
	import type { Snippet } from 'svelte';
	import { siSpotify, siApplemusic, siBandcamp, siSoundcloud } from 'simple-icons';
	const marks = {
		Spotify: siSpotify,
		'Apple Music': siApplemusic,
		Bandcamp: siBandcamp,
		SoundCloud: siSoundcloud
	};
	let {
		provider,
		editing,
		children
	}: { provider: keyof typeof marks; editing?: boolean; children: Snippet } = $props();
	let loaded = $state(false);
</script>

{#snippet identity()}
	<svg aria-hidden="true" viewBox="0 0 24 24" class="size-[clamp(2rem,14cqmin,3rem)] fill-current">
		<path d={marks[provider].path} />
	</svg>
	<strong class="text-lg" style="font-family:var(--theme-font-heading)">{provider}</strong>
{/snippet}

{#if editing}
	<div class="flex size-full flex-col items-center justify-center gap-2 p-2 text-center">
		{@render identity()}
	</div>
{:else if loaded}
	{@render children()}
{:else}
	<button
		type="button"
		class="group/player flex size-full cursor-pointer flex-col items-center justify-center gap-2 p-2 text-center focus-visible:outline-2 focus-visible:-outline-offset-4"
		onclick={() => (loaded = true)}
	>
		{@render identity()}
		<span
			class="mt-1 rounded-full bg-current/10 px-4 py-2 text-sm font-medium group-hover/player:bg-current/15 motion-safe:transition-colors"
		>
			Load player
		</span>
	</button>
{/if}
