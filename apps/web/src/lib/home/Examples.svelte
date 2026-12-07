<script lang="ts">
	import { Icon } from '@atmo-dev/kit';
	import Headphones from '@sketchyicons/svelte/icons/headphones';
	import Clapperboard from '@sketchyicons/svelte/icons/clapperboard';
	import MessageCircle from '@sketchyicons/svelte/icons/message-circle';
	import PenLine from '@sketchyicons/svelte/icons/pen-line';
	import Heart from '@sketchyicons/svelte/icons/heart';
	import Float from './Float.svelte';

	// Four cards as they look on a page, with made-up content. Static: nothing is fetched.
	const tracks = [
		{ title: 'Sunday Morning', artist: 'The Velvet Underground', ago: 'now' },
		{ title: 'Dreams', artist: 'Fleetwood Mac', ago: '4 min' },
		{ title: 'Pink + White', artist: 'Frank Ocean', ago: '9 min' }
	];
	const reviews = [
		{ title: 'Past Lives', stars: 5, hue: 'bg-accent-200 dark:bg-accent-900' },
		{ title: 'Paddington 2', stars: 5, hue: 'bg-base-200 dark:bg-base-700' },
		{ title: 'Dune', stars: 4, hue: 'bg-accent-100 dark:bg-accent-950' }
	];
	const posts = [
		{ title: 'I tried a new hobby every week for a year', date: 'Nov 28' },
		{ title: 'Notes on making bread', date: 'Oct 3' }
	];

	const label = 'text-base-600 dark:text-base-400 flex items-center gap-2 text-xs font-medium';
</script>

<div class="mx-auto grid w-full max-w-4xl items-start gap-8 sm:grid-cols-2 sm:gap-x-14 sm:gap-y-8">
	<Float tilt={-2.5} class="p-5">
		<p class={label}><Icon img={Headphones} size={16} />Listening to</p>
		<ul class="mt-4 flex flex-col gap-3">
			{#each tracks as track, i (track.title)}
				<li class="flex items-center gap-3">
					<span
						class={[
							'grid size-10 shrink-0 place-items-center rounded-lg border-2 border-current',
							i === 0 ? 'bg-accent-300 text-base-950' : 'text-base-400 dark:text-base-500'
						]}
					>
						<span class="size-2 rounded-full bg-current"></span>
					</span>
					<span class="min-w-0 flex-1">
						<span class="block truncate text-sm font-semibold">{track.title}</span>
						<span class="text-base-600 dark:text-base-400 block truncate text-xs">
							{track.artist}
						</span>
					</span>
					<span class="text-base-500 text-xs">{track.ago}</span>
				</li>
			{/each}
		</ul>
	</Float>

	<Float tilt={2} delay={-2} class="p-5 sm:mt-16">
		<p class={label}><Icon img={Clapperboard} size={16} />Movie reviews</p>
		<div class="mt-4 grid grid-cols-3 gap-3">
			{#each reviews as review (review.title)}
				<div>
					<div
						class={[
							'border-base-900 dark:border-base-600 grid aspect-2/3 place-items-center rounded-lg border-2 p-2 text-center',
							review.hue
						]}
					>
						<span class="font-hand text-sm leading-tight font-bold">{review.title}</span>
					</div>
					<p
						class="text-accent-500 dark:text-accent-400 mt-1.5 text-center text-xs tracking-widest"
						aria-label="{review.stars} of 5 stars"
					>
						{'★'.repeat(review.stars)}<span class="text-base-300 dark:text-base-600">
							{'★'.repeat(5 - review.stars)}
						</span>
					</p>
				</div>
			{/each}
		</div>
	</Float>

	<Float tilt={1.5} delay={-4} class="p-5 sm:ml-10">
		<p class={label}><Icon img={MessageCircle} size={16} />Latest post</p>
		<div class="mt-4 flex gap-3">
			<span
				class="bg-accent-300 text-base-950 font-hand grid size-10 shrink-0 place-items-center rounded-full border-2 border-current text-sm font-bold"
			>
				M
			</span>
			<div class="min-w-0">
				<p class="text-sm">
					<span class="font-semibold">Mia</span>
					<span class="text-base-500">· 2h</span>
				</p>
				<p class="mt-1 text-sm leading-relaxed">
					The tomatoes on my balcony finally turned red. Three of them. I'm a farmer now.
				</p>
				<p class="text-base-500 mt-2 flex items-center gap-1.5 text-xs">
					<Icon img={Heart} size={14} /> 24
				</p>
			</div>
		</div>
	</Float>

	<Float tilt={-1.5} delay={-6} class="p-5 sm:mr-8">
		<p class={label}><Icon img={PenLine} size={16} />Blog</p>
		<ul class="mt-4 flex flex-col gap-3">
			{#each posts as post (post.title)}
				<li
					class="border-base-300 dark:border-base-600 border-b-2 border-dashed pb-3 last:border-0"
				>
					<span class="block text-sm font-semibold">{post.title}</span>
					<span class="text-base-500 text-xs">{post.date}</span>
				</li>
			{/each}
		</ul>
	</Float>
</div>
