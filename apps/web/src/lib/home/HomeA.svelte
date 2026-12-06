<script lang="ts">
	import { BRAND } from '#lib/brand.ts';
	import Mark from './Mark.svelte';
	import Start from './Start.svelte';

	// Concept A: almost only type, and one real page shown small.
	const example = 'flo-bit.dev';
	const reasons = [
		[
			'Yours',
			'Your page is saved in your own Bluesky account. It stays yours, whatever happens to us.'
		],
		[
			'Free',
			'No plans and no new password. You sign in with the Bluesky account you already have.'
		],
		['Open', 'The code is open source, and your page can live on your own domain.']
	];
</script>

<main class="mx-auto w-full max-w-6xl flex-1 px-6 sm:px-10">
	<section
		class="grid items-center gap-x-16 gap-y-14 pt-24 pb-16 lg:min-h-[calc(100dvh-5rem)] lg:grid-cols-[1fr_minmax(0,30rem)] lg:py-16"
	>
		<div class="max-w-xl">
			<Mark class="size-9" />
			<h1
				class="mt-8 text-5xl leading-[1.05] font-semibold tracking-tight text-balance sm:text-6xl"
			>
				Your own page on the web.
			</h1>
			<p class="text-base-600 dark:text-base-400 mt-6 max-w-md text-lg leading-relaxed">
				Build it out of cards: links, photos, posts, music. Free, and saved in your Bluesky account,
				not ours.
			</p>
			<Start class="mt-9" />
		</div>

		<a
			href="/{example}"
			class="group focus-visible:outline-accent-600 dark:focus-visible:outline-accent-400 block rounded-3xl focus-visible:outline-2 focus-visible:outline-offset-4"
		>
			<div
				class="border-base-200 dark:border-base-800 overflow-hidden rounded-3xl border transition-transform duration-500 ease-out group-hover:-translate-y-1 motion-reduce:transition-none"
			>
				<img
					src="/home/example-light.webp"
					alt="The page of {example}: a photo, a name, and cards with posts and projects."
					width="1280"
					height="1000"
					class="block w-full dark:hidden"
				/>
				<img
					src="/home/example-dark.webp"
					alt="The page of {example}: a photo, a name, and cards with posts and projects."
					width="1280"
					height="1000"
					loading="lazy"
					class="hidden w-full dark:block"
				/>
			</div>
			<p class="text-base-500 dark:text-base-400 mt-3 text-center text-sm">
				{BRAND.domain}/{example}
			</p>
		</a>
	</section>

	<section
		class="border-base-200 dark:border-base-800 grid gap-x-12 gap-y-8 border-t py-16 sm:grid-cols-3"
	>
		{#each reasons as [title, text] (title)}
			<div>
				<h2 class="font-semibold">{title}</h2>
				<p class="text-base-600 dark:text-base-400 mt-2 max-w-xs leading-relaxed">{text}</p>
			</div>
		{/each}
	</section>
</main>
