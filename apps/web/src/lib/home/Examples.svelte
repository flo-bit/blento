<script lang="ts">
	import Card from './Card.svelte';
	import Stars from './Stars.svelte';

	// Four cards as they look on a site, drawn like their card components (LastFM recent tracks,
	// Popfeed reviews, latest Bluesky post, blog). Static: nothing is fetched. Covers and posters
	// are small copies in static/home (sources in the homepage report).
	const tracks = [
		{ title: 'Dancing Queen', artist: 'ABBA', cover: 'arrival', ago: 'Now' },
		{ title: 'Here Comes the Sun', artist: 'The Beatles', cover: 'abbey-road', ago: '4m ago' },
		{ title: 'Dreams', artist: 'Fleetwood Mac', cover: 'rumours', ago: '8m ago' }
	];
	const reviews = [
		{ title: 'Spirited Away', year: 2001, poster: 'spirited-away', stars: 5 },
		{ title: 'Toy Story', year: 1995, poster: 'toy-story', stars: 5 },
		{ title: 'Up', year: 2009, poster: 'up', stars: 4 }
	];
	const posts = [
		{ title: 'A year of trying a new hobby every week', date: 'Nov 28, 2026' },
		{ title: 'Notes on baking bread', date: 'Oct 3, 2026' }
	];
</script>

<div class="mx-auto grid w-full max-w-4xl items-start gap-8 sm:grid-cols-2 sm:gap-x-12">
	<Card tilt={-2} class="flex flex-col gap-3 p-4">
		{#each tracks as track (track.title)}
			<div class="flex w-full items-center gap-3">
				<img
					src="/home/{track.cover}.webp"
					alt=""
					width="40"
					height="40"
					class="size-10 shrink-0 rounded-lg object-cover"
				/>
				<div class="min-w-0 flex-1">
					<div class="inline-flex w-full max-w-full justify-between gap-2">
						<div class="text-accent-500 min-w-0 flex-1 truncate font-semibold">
							{track.title}
						</div>
						{#if track.ago === 'Now'}
							<div class="flex shrink-0 items-center gap-1 text-xs text-green-500">
								<span
									class="inline-block size-2 rounded-full bg-green-500 motion-safe:animate-pulse"
								></span>
								Now
							</div>
						{:else}
							<div class="shrink-0 text-xs">{track.ago}</div>
						{/if}
					</div>
					<div class="my-1 truncate text-xs">{track.artist}</div>
				</div>
			</div>
		{/each}
	</Card>

	<Card tilt={1.5} delay={-2} class="p-4 sm:mt-16">
		<div class="grid grid-cols-3 gap-3">
			{#each reviews as review (review.title)}
				<figure class="min-w-0">
					<img
						src="/home/{review.poster}.webp"
						alt="Poster of {review.title}"
						width="250"
						height="375"
						class="border-base-300 dark:border-base-800 bg-base-200 dark:bg-base-800 aspect-2/3 w-full rounded-lg border object-contain"
					/>
					<figcaption class="mt-2">
						<div class="truncate text-sm leading-tight font-semibold">{review.title}</div>
						<div class="text-base-500 text-xs">{review.year}</div>
						<div class="mt-1"><Stars stars={review.stars} /></div>
					</figcaption>
				</figure>
			{/each}
		</div>
	</Card>

	<Card tilt={1} delay={-4} class="p-4 sm:ml-10">
		<div class="flex items-center gap-2 text-sm">
			<span
				class="bg-accent-200 text-accent-900 grid size-6 place-items-center rounded-full text-xs font-bold"
			>
				M
			</span>
			<span class="font-semibold">Mia</span>
			<span class="text-base-500">@mia.page · 2h</span>
		</div>
		<p class="mt-3 text-sm leading-relaxed">
			The tomatoes on my balcony finally turned red. All three of them. I'm basically a farmer now.
		</p>
	</Card>

	<Card tilt={-1.5} delay={-6} class="flex flex-col gap-6 p-6 sm:mr-8">
		{#each posts as post (post.title)}
			<article>
				<div class="text-base-500 text-xs">{post.date}</div>
				<div class="text-base-900 dark:text-base-50 mt-2 text-lg leading-6 font-semibold">
					{post.title}
				</div>
			</article>
		{/each}
	</Card>
</div>
