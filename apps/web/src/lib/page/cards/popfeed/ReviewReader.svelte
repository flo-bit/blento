<script lang="ts">
	import { tick } from 'svelte';
	import { Button, Icon, Modal } from '@atmo-dev/kit';
	import { Rating } from '@atmo-dev/kit/watch';
	import { ArrowUpRight } from '@sketchyicons/svelte';
	import { safeHref, safeSrc } from '../../safe.ts';
	import { tmdbHref, type Media } from './media.ts';
	import Poster from './Poster.svelte';
	import { reviewDay, type Review } from './review.ts';
	import tmdb from './tmdb.svg?inline';

	// The whole review, read in place. The author's rating and words lead; catalog facts (year,
	// runtime, genres, artwork) sit apart with their source. Spoiler text is not in the document
	// until the reader asks for it.
	let {
		review,
		media,
		trigger,
		close
	}: { review: Review; media?: Media; trigger: HTMLElement; close: () => void } = $props();
	let open = $state(true);
	let revealed = $state(false);
	let text = $state<HTMLDivElement>();
	const title = $derived(review.title || media?.title || 'Review');
	const scene = $derived(media?.backdrop?.url ?? review.backdrop);
	const year = $derived(review.year ?? (media?.year ? String(media.year) : undefined));
	const facts = $derived(
		media
			? [
					media.runtime ? `${media.runtime} min` : undefined,
					media.genres.slice(0, 3).join(', ') || undefined
				].filter(Boolean)
			: []
	);
	const muted = 'text-base-600 dark:text-base-400';
	async function reveal() {
		revealed = true;
		await tick();
		text?.focus({ preventScroll: true });
	}
</script>

<Modal
	bind:open
	{title}
	aria-describedby={undefined}
	class={scene
		? 'max-w-[35rem] overflow-x-hidden p-0 sm:p-0 [&>header]:absolute [&>header]:top-3 [&>header]:right-4 [&>header]:z-10 [&>header]:mb-0 [&>header>button]:bg-black/55 [&>header>button]:text-white [&>header>div]:sr-only'
		: 'max-w-[35rem] [&>header]:mb-4'}
	onCloseAutoFocus={(event) => {
		event.preventDefault();
		trigger.focus({ preventScroll: true });
		close();
	}}
>
	<div class="reader">
		{#if scene}
			<!-- The still fills the dialog edge to edge; the title rides on it. -->
			<div class="relative bg-black">
				<img
					alt=""
					src={safeSrc(scene)}
					class="aspect-video w-full object-cover object-[50%_30%]"
				/>
				<div
					class="absolute inset-x-0 bottom-0 bg-linear-to-t from-black/85 to-transparent px-5 pt-16 pb-4 text-white sm:px-7"
				>
					{#if media?.logo}
						<img
							src={safeSrc(media.logo.url)}
							alt={title}
							class="max-h-16 w-auto max-w-[60%] object-contain object-left drop-shadow-[0_1px_6px_rgb(0_0_0/0.6)]"
						/>
					{:else}
						<p class="text-2xl leading-tight font-semibold tracking-tight" aria-hidden="true">
							{title}
						</p>
					{/if}
				</div>
			</div>
		{/if}
		<div class={[scene && 'p-5 sm:p-7']}>
			<div class="mb-5 flex items-center gap-4">
				{#if review.poster}
					<span class="w-16 shrink-0"><Poster {review} rating={false} /></span>
				{/if}
				<div class="grid gap-1.5">
					{#if review.rating}<Rating rating={review.rating} size="size-5" />{/if}
					<p class={['text-sm', muted]}>
						{[
							year,
							review.at
								? `${review.revisit ? 'Rewatched' : 'Reviewed'} ${reviewDay(review.at, true)}`
								: ''
						]
							.filter(Boolean)
							.join(' · ')}
					</p>
				</div>
			</div>
			{#if review.spoilers && !revealed}
				<p class={['mb-3 text-sm', muted]}>This review contains spoilers.</p>
				<Button variant="secondary" onclick={reveal}>Show spoilers</Button>
			{:else if review.text}
				<div
					tabindex="-1"
					bind:this={text}
					class="space-y-4 font-serif text-[1.0625rem] leading-relaxed wrap-anywhere outline-none"
				>
					{#each review.text.split(/\n{2,}/) as paragraph, index (index)}
						<p class={['whitespace-pre-line', index === 0 && 'text-xl leading-snug']}>
							{paragraph}
						</p>
					{/each}
				</div>
			{/if}
			<div
				class="border-base-200 dark:border-base-800 mt-6 flex flex-wrap items-center justify-between gap-x-4 gap-y-3 border-t pt-4"
			>
				<a
					class="text-accent-700 dark:text-accent-300 inline-flex min-h-6 items-center gap-1.5 text-sm font-semibold"
					href={safeHref(review.href)}
					target="_blank"
					rel="noopener noreferrer"
				>
					Open on Popfeed <Icon img={ArrowUpRight} size={16} />
				</a>
				{#if media}
					<a
						class={['inline-flex min-h-6 items-center gap-2 text-xs', muted]}
						href={safeHref(tmdbHref(media))}
						target="_blank"
						rel="noopener noreferrer"
					>
						{#if facts.length}<span>{facts.join(' · ')}</span>{/if}
						<span class="inline-flex items-center gap-1.5">
							Info from <img src={safeSrc(tmdb)} alt="TMDB" class="h-2.5 w-auto" />
						</span>
					</a>
				{/if}
			</div>
		</div>
	</div>
</Modal>

<style>
	.reader :global(a) {
		text-decoration: none;
	}
	.reader :global(a:focus-visible) {
		outline: 2px solid currentColor;
		outline-offset: 2px;
	}
</style>
