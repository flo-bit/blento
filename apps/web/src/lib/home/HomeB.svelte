<script lang="ts">
	import Start from './Start.svelte';

	// Concept B: one example page that keeps turning into another: other layout, other colours.
	// A block is [left, top, width, height] on a 12 × 8 grid.
	type Box = [number, number, number, number];
	type Look = {
		theme: string;
		dark: boolean;
		profile: Box;
		blocks: Box[];
		accent: number;
	};

	const looks: Look[] = [
		{
			theme: 'pink',
			dark: false,
			profile: [0, 0, 3, 8],
			blocks: [
				[3, 0, 5, 4],
				[8, 0, 4, 2],
				[8, 2, 4, 2],
				[3, 4, 3, 4],
				[6, 4, 6, 4]
			],
			accent: 0
		},
		{
			theme: 'sky',
			dark: true,
			profile: [0, 0, 12, 3],
			blocks: [
				[0, 3, 3, 5],
				[3, 3, 6, 3],
				[9, 3, 3, 3],
				[3, 6, 4, 2],
				[7, 6, 5, 2]
			],
			accent: 2
		},
		{
			theme: 'amber',
			dark: false,
			profile: [0, 0, 3, 8],
			blocks: [
				[3, 0, 3, 3],
				[6, 0, 6, 5],
				[3, 3, 3, 5],
				[6, 5, 3, 3],
				[9, 5, 3, 3]
			],
			accent: 3
		}
	];

	let index = $state(0);
	const look = $derived(looks[index]);
	const next = () => (index = (index + 1) % looks.length);

	// Changes by itself while it is on screen, unless the person prefers no motion.
	function autoplay(node: HTMLElement) {
		if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
		let timer: ReturnType<typeof setInterval> | undefined;
		const observer = new IntersectionObserver(([entry]) => {
			clearInterval(timer);
			if (entry.isIntersecting) timer = setInterval(next, 4500);
		});
		observer.observe(node);
		return () => {
			observer.disconnect();
			clearInterval(timer);
		};
	}

	const box = ([x, y, w, h]: Box) =>
		`left:${(x / 12) * 100}%;top:${(y / 8) * 100}%;width:${(w / 12) * 100}%;height:${(h / 8) * 100}%`;
</script>

<main
	class="mx-auto flex w-full max-w-3xl flex-1 flex-col items-center justify-center px-6 pt-20 pb-10 text-center"
>
	<h1 class="text-5xl leading-[1.05] font-semibold tracking-tight text-balance sm:text-6xl">
		A page that looks like you.
	</h1>
	<p class="text-base-600 dark:text-base-400 mt-6 max-w-md text-lg leading-relaxed">
		Arrange cards, pick your colours, add your posts, music and photos. Free, and saved in your own
		Bluesky account.
	</p>
	<Start class="mt-9" />

	<button
		type="button"
		aria-label="Show another example page"
		onclick={next}
		{@attach autoplay}
		class={[
			'page focus-visible:outline-accent-600 dark:focus-visible:outline-accent-400 mt-14 block aspect-[3/2] w-full max-w-xl cursor-pointer rounded-3xl p-[3%] focus-visible:outline-2 focus-visible:outline-offset-4',
			look.theme,
			look.dark ? 'bg-base-900' : 'bg-base-200/70 dark:bg-base-100'
		]}
	>
		<span class="relative block size-full">
			<span class="absolute p-[1.5%]" style={box(look.profile)}>
				<span
					class={[
						'block aspect-square rounded-full',
						look.profile[2] > 6 ? 'h-[55%]' : 'w-[60%]',
						look.dark ? 'bg-base-600' : 'bg-base-400'
					]}
				></span>
				<span
					class={[
						'mt-[8%] block h-2 w-16 max-w-full rounded-full sm:h-2.5',
						look.profile[2] > 6 && 'mt-[2%]!',
						look.dark ? 'bg-base-200' : 'bg-base-800'
					]}
				></span>
			</span>
			{#each look.blocks as block, i (i)}
				<span class="absolute p-[1.5%]" style={box(block)}>
					<span
						class={[
							'block size-full rounded-xl sm:rounded-2xl',
							i === look.accent
								? 'bg-accent-400'
								: look.dark
									? 'bg-base-800'
									: 'bg-base-50 dark:bg-base-300'
						]}
					></span>
				</span>
			{/each}
		</span>
	</button>
</main>

<style>
	.page,
	.page span {
		transition:
			left 1.4s,
			top 1.4s,
			width 1.4s,
			height 1.4s,
			margin 1.4s,
			background-color 1.4s;
		transition-timing-function: cubic-bezier(0.65, 0, 0.35, 1);
	}
	@media (prefers-reduced-motion: reduce) {
		.page,
		.page span {
			transition: none;
		}
	}
</style>
