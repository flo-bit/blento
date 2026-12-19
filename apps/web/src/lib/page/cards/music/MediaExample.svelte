<script lang="ts">
	import CardExample from '../CardExample.svelte';

	let {
		message,
		layout = 'track',
		look
	}: {
		message: string;
		layout?: 'track' | 'history' | 'gallery' | 'photo' | 'stream';
		look?: string;
	} = $props();
	const tracks = [
		{ cover: 'coast', title: 'Afterglow', artist: 'Mina Park' },
		{ cover: 'city', title: 'Transit', artist: 'Near Side' },
		{ cover: 'fruit', title: 'Daybreak', artist: 'Orchard' }
	];
</script>

<div
	class="media-example flex size-full flex-col items-center justify-center overflow-hidden text-center"
>
	<div class="sample relative min-h-0 w-full flex-1 overflow-hidden">
		<CardExample>
			{#if layout === 'photo' || layout === 'stream'}
				<img
					class="size-full object-cover"
					src={layout === 'stream' ? '/home/preview/city.webp' : '/home/preview/coast.webp'}
					alt=""
				/>
			{:else if layout === 'gallery'}
				<div class="grid size-full grid-cols-3 gap-1">
					<img class="size-full min-h-0 object-cover" src="/home/preview/coast.webp" alt="" />
					<img class="size-full min-h-0 object-cover" src="/home/preview/harbor.webp" alt="" />
					<img class="size-full min-h-0 object-cover" src="/home/preview/city.webp" alt="" />
				</div>
			{:else if look === 'artwork'}
				<img class="size-full object-cover" src="/home/preview/covers/coast.jpg" alt="" />
			{:else if look === 'vinyl'}
				<div class="flex size-full items-center justify-center p-3">
					<div class="relative mr-[12%] aspect-square h-full max-h-[60cqw]">
						<span class="absolute inset-0 translate-x-1/3 rounded-full bg-current"></span>
						<img
							class="relative size-full rounded-sm object-cover"
							src="/home/preview/covers/coast.jpg"
							alt=""
						/>
					</div>
				</div>
			{:else}
				<div
					class={[
						'tracks flex size-full gap-3 p-3 text-left',
						look === 'shelf' ? 'items-center' : 'flex-col justify-center'
					]}
				>
					{#each tracks.slice(0, layout === 'history' ? 3 : 1) as track (track.cover)}
						<div class="flex min-w-0 items-center gap-3">
							<img
								class="aspect-square shrink-0 rounded-md object-cover"
								class:shelf={look === 'shelf'}
								src={track.cover === 'coast'
									? '/home/preview/covers/coast.jpg'
									: track.cover === 'fruit'
										? '/home/preview/covers/fruit.jpg'
										: '/home/preview/covers/city.jpg'}
								alt=""
							/>
							{#if look !== 'shelf'}
								<div class="min-w-0 text-sm">
									<strong class="block truncate">{track.title}</strong><span class="block truncate">
										{track.artist}
									</span>
								</div>
							{/if}
						</div>
					{/each}
				</div>
			{/if}
		</CardExample>
	</div>
	<span class="order-first shrink-0 px-3 py-3 text-sm leading-tight font-medium text-balance">
		{message}
	</span>
</div>

<style>
	.media-example {
		container: media-example / size;
	}
	.tracks img {
		width: clamp(2rem, 19cqmin, 4rem);
	}
	.tracks img.shelf {
		width: 100%;
	}
	@container media-example (height < 15rem) {
		.tracks > div:nth-child(3) {
			display: none;
		}
	}
	@container media-example (height < 11rem) {
		.tracks > div:nth-child(2) {
			display: none;
		}
	}
	@container media-example (height < 8rem) {
		.sample {
			display: none;
		}
	}
</style>
