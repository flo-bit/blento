<script lang="ts">
	import { siBluesky, siGithub } from 'simple-icons';
	import Card from './Card.svelte';

	// Six cards around the headline, as on blento.app: drawn like a site's cards (image, map,
	// latest post, GitHub, link, song). Static and decorative. `side` picks the three for one side.
	let { side }: { side: 'left' | 'right' } = $props();

	// A fixed contribution pattern (0 to 3), 7 rows by 9 weeks.
	const weeks = [
		[0, 1, 2, 0, 1, 3, 0],
		[1, 2, 0, 1, 3, 2, 1],
		[0, 3, 2, 1, 0, 2, 3],
		[2, 1, 3, 2, 1, 0, 1],
		[1, 0, 1, 3, 2, 3, 2],
		[3, 2, 0, 2, 1, 1, 0],
		[0, 1, 3, 1, 2, 3, 1],
		[2, 3, 1, 0, 3, 2, 2],
		[1, 2, 2, 3, 1, 0, 3]
	];
	const shades = [
		'bg-base-300/70 dark:bg-base-800',
		'bg-accent-300',
		'bg-accent-400',
		'bg-accent-500'
	];
	const size = 'size-36 xl:size-40';
</script>

{#if side === 'left'}
	<Card tilt={-8} class="{size} hero-card">
		<img src="/home/corgi.webp" alt="" class="size-full object-cover" />
	</Card>
	<Card tilt={-3} delay={-3} class="{size} hero-card p-3 max-lg:hidden">
		<svg viewBox="0 0 100 100" class="absolute inset-0 size-full" aria-hidden="true">
			<rect width="100" height="100" class="fill-base-100 dark:fill-base-800" />
			<path
				d="M-5 70 Q30 60 50 72 T105 62 V105 H-5Z"
				class="fill-sky-200/70 dark:fill-sky-900/60"
			/>
			<g fill="none" class="stroke-base-300 dark:stroke-base-700" stroke-width="3">
				<path
					d="M-5 30 40 22 62 40 105 30M28-5 40 22 34 55 44 105M62 40 70 105M-5 50 34 55 62 40"
				/>
			</g>
			<path
				d="M50 22a11 11 0 0 0-11 11c0 8 11 18 11 18s11-10 11-18a11 11 0 0 0-11-11Z"
				class="fill-accent-500"
			/>
			<circle cx="50" cy="33" r="4" class="fill-base-50" />
		</svg>
		<span
			class="bg-base-50/80 dark:bg-base-900/80 absolute bottom-2 left-2 rounded-lg px-2 py-0.5 text-xs font-semibold backdrop-blur"
		>
			Lisbon
		</span>
	</Card>
	<Card tilt={-10} delay={-5} class="{size} hero-card flex flex-col p-3 max-lg:hidden">
		<div class="flex items-center gap-1.5 text-xs">
			<span class="font-semibold">Mia</span>
			<span class="text-base-500">2h</span>
			<svg viewBox="0 0 24 24" class="ml-auto size-3.5 fill-[#0a7aff]" aria-hidden="true">
				<path d={siBluesky.path} />
			</svg>
		</div>
		<p class="mt-2 text-sm leading-snug">Made my own website today and it has a dog on it 🐶</p>
	</Card>
{:else}
	<Card
		tilt={8}
		delay={-1}
		class="{size} hero-card flex flex-col justify-between p-3 max-lg:hidden"
	>
		<div class="flex items-center gap-2">
			<svg viewBox="0 0 24 24" class="fill-base-950 size-5 dark:fill-white" aria-hidden="true">
				<path d={siGithub.path} />
			</svg>
			<span class="truncate font-bold">mia</span>
		</div>
		<div class="grid grid-flow-col grid-rows-7 gap-0.5 self-center">
			{#each weeks as week, w (w)}
				{#each week as level, d (d)}
					<span class="size-2 rounded-[2px] {shades[level]}"></span>
				{/each}
			{/each}
		</div>
	</Card>
	<Card tilt={-4} delay={-4} class="{size} hero-card flex flex-col p-4 max-lg:hidden">
		<div
			class="bg-base-100 border-base-300 dark:border-base-800 dark:bg-base-900 mb-2 inline-flex size-8 items-center justify-center rounded-xl border text-base"
		>
			🍞
		</div>
		<div class="text-lg leading-tight font-bold">My sourdough recipe</div>
		<div class="text-accent-600 dark:text-accent-400 mt-auto text-xs font-semibold">mia.blog</div>
	</Card>
	<Card tilt={6} delay={-6} class="{size} hero-card">
		<img src="/home/rumours.webp" alt="" class="size-full object-cover" />
		<div
			class="from-base-950/80 absolute inset-x-0 bottom-0 bg-linear-to-t to-transparent p-3 pt-8 text-white"
		>
			<div class="truncate text-sm font-semibold">Go Your Own Way</div>
			<div class="truncate text-xs opacity-80">Fleetwood Mac</div>
		</div>
	</Card>
{/if}
