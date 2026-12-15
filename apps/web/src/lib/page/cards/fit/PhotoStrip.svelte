<script lang="ts">
	import { Icon, PhotoLightbox, type Photo } from '@atmo-dev/kit';
	import { ChevronLeft, ChevronRight } from '@sketchyicons/svelte';
	import { safeSrc, cellStyle } from '../../safe.ts';

	// Every photo side by side at its own proportions, in one native sideways scroller. The strip
	// takes the height its parent gives it (the reader hands it what the viewport has left), and
	// a tap opens the same photo in Kit's lightbox.
	let { photos }: { photos: Photo[] } = $props();
	let strip: HTMLDivElement;
	let open = $state(false);
	let index = $state(0);
	let trigger = $state<HTMLButtonElement>();
	let start = $state(true);
	let end = $state(false);

	function measure() {
		start = Math.abs(strip.scrollLeft) < 2;
		end = Math.abs(strip.scrollLeft) + strip.clientWidth >= strip.scrollWidth - 2;
	}
	const ratio = (photo: Photo) =>
		photo.width && photo.height ? photo.width / photo.height : undefined;
</script>

<div class="strip group/strip relative">
	<div
		bind:this={strip}
		onscroll={measure}
		bind:clientWidth={null, measure}
		role="group"
		aria-label={`${photos.length} photos`}
		class="flex h-full [scrollbar-width:none] gap-2 overflow-x-auto overflow-y-hidden overscroll-x-contain px-5 motion-safe:scroll-smooth"
	>
		{#each photos as photo, i (i)}
			<button
				type="button"
				class="photo focus-visible:outline-accent-500 relative shrink-0 cursor-pointer overflow-hidden rounded-lg focus-visible:outline-2 focus-visible:-outline-offset-2"
				style={cellStyle({ 'aspect-ratio': ratio(photo) })}
				aria-label={`View photo ${i + 1} of ${photos.length}${photo.alt ? `: ${photo.alt}` : ''}`}
				onclick={(event) => {
					trigger = event.currentTarget;
					index = i;
					open = true;
				}}
			>
				<img
					src={safeSrc(photo.thumbnail || photo.src)}
					alt={photo.alt ?? ''}
					width={photo.width}
					height={photo.height}
					draggable="false"
					class="h-full w-auto max-w-none"
				/>
				{#if photo.alt}
					<span
						aria-hidden="true"
						class="absolute bottom-1.5 left-1.5 rounded bg-black/65 px-1 text-[10px] font-semibold text-white"
					>
						ALT
					</span>
				{/if}
			</button>
		{/each}
	</div>
	{#each [-1, 1] as direction (direction)}
		<button
			type="button"
			aria-label={direction < 0 ? 'Previous photos' : 'More photos'}
			disabled={direction < 0 ? start : end}
			onclick={() => strip.scrollBy({ left: direction * strip.clientWidth * 0.7 })}
			class={[
				'absolute top-1/2 hidden size-8 -translate-y-1/2 cursor-pointer place-items-center rounded-full bg-black/60 text-white group-hover/strip:grid focus-visible:grid disabled:hidden! pointer-coarse:hidden!',
				direction < 0 ? 'left-2' : 'right-2'
			]}
		>
			<Icon img={direction < 0 ? ChevronLeft : ChevronRight} size={18} />
		</button>
	{/each}
</div>
<PhotoLightbox {photos} bind:open bind:index returnFocus={trigger} />

<style>
	/* A size container, so the photos can follow a height that flexing decided. */
	.strip {
		container-type: size;
		height: 100%;
	}
	.photo {
		height: 100cqh;
	}
</style>
