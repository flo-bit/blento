<script lang="ts">
	import { Button, Icon } from '@atmo-dev/kit';
	import { AtmosphereLogo, plyr } from '@atmo-dev/kit/logos';
	import { ArrowUpRight } from '@sketchyicons/svelte';

	let { ontry }: { ontry: (href: string) => void } = $props();
	const album = 'https://plyr.fm/album/alb_tebyc5u5qafmrqdmdmdgbb6c.3mkzcirc5wr2s';
</script>

<!-- An illustration, not a mounted player. Trying it only fills the field. -->
<section aria-label="plyr.fm album example" class="mt-4 px-1">
	<div class="bg-base-100 dark:bg-base-900 flex items-center gap-3 rounded-xl p-3">
		<div aria-hidden="true" class="relative mr-1 size-12 shrink-0 sm:size-14">
			<img alt="" src="/home/preview/covers/coast.jpg" class="size-full rounded-md object-cover" />
			<span
				class="bg-base-100 dark:bg-base-900 absolute -right-2 -bottom-1 grid size-6 place-items-center rounded-full"
			>
				<AtmosphereLogo logo={plyr} alt="" size={20} />
			</span>
		</div>
		<div class="min-w-0 flex-1 text-xs">
			<strong class="block text-sm font-medium">demos</strong>
			David Hawk
			<span class="text-base-600 dark:text-base-400 block">3 tracks · 12:39</span>
		</div>
		<Button size="sm" variant="secondary" onclick={() => ontry(album)}>Try album</Button>
	</div>
	<a
		class="text-base-600 dark:text-base-400 mt-1 inline-flex min-h-9 items-center gap-1 text-xs hover:underline"
		href="https://plyr.fm/"
		target="_blank"
		rel="noopener noreferrer"
	>
		Share your music on plyr.fm<Icon img={ArrowUpRight} size={14} />
	</a>
</section>
