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

{#if loaded && !editing}
	{@render children()}
{:else}
	<button
		class="group/player flex size-full flex-col items-center justify-center gap-2 p-2 text-center enabled:cursor-pointer"
		disabled={editing}
		onclick={() => (loaded = true)}
	>
		<svg
			aria-hidden="true"
			viewBox="0 0 24 24"
			class="size-[clamp(2rem,14cqmin,3rem)] fill-current"
		>
			<path d={marks[provider].path} />
		</svg>
		<strong class="text-lg" style="font-family:var(--theme-font-heading)">{provider}</strong>
		{#if !editing}<span
				class="mt-1 rounded-full bg-current/10 px-4 py-2 text-sm font-medium group-hover/player:bg-current/15 motion-safe:transition-colors"
			>
				Load player
			</span>{/if}
	</button>
{/if}
