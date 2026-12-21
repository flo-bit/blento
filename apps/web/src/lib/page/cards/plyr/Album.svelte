<script lang="ts">
	import { Icon } from '@atmo-dev/kit';
	import type { PlyrItem, PlyrPlayer } from '@atmo-dev/kit/plyr';
	import {
		ArrowUpRight,
		Disc3,
		LoaderCircle,
		Pause,
		Play,
		SkipBack,
		SkipForward
	} from '@sketchyicons/svelte';
	import { cellStyle, safeHref, safeSrc } from '../../safe.ts';

	let {
		item,
		player,
		loadFrame,
		preview
	}: { loadFrame: () => void } & (
		| { item: PlyrItem; player: PlyrPlayer; preview?: never }
		| {
				item?: never;
				player?: never;
				preview: { title: string; artist?: string; edition: string; failed: boolean };
		  }
	) = $props();
	const title = $derived(
		preview?.title ?? (item?.title || (item?.kind === 'album' ? 'Album' : 'Playlist'))
	);
	const tracks = $derived(item?.tracks ?? []);
	const active = $derived(player && item && player.item === item ? player : undefined);
	const index = $derived(active?.index ?? 0);
	const song = $derived(tracks[index]);
	const status = $derived(active?.status ?? 'idle');
	const elapsed = $derived(active?.position ?? 0);
	const duration = $derived(active?.duration || song?.duration);
	const artists = $derived([...new Set(tracks.map((track) => track.artist).filter(Boolean))]);
	const total = $derived(
		tracks.every((track) => track.duration) &&
			tracks.reduce((sum, track) => sum + (track.duration ?? 0), 0)
	);
	// Kit includes the collection cover as a fallback on each track. Keep the sleeve still
	// when advancing through releases with different artwork on individual songs.
	const cover = $derived(safeSrc(tracks.find((track) => track.artwork)?.artwork));
	let broken = $state<string>();
	let list = $state<HTMLDivElement>();
	const rows = $state<HTMLButtonElement[]>([]);
	// Keep the playing row visible on long releases without moving the page or stealing focus.
	$effect(() => {
		if (!active || !list) return;
		const row = rows[index];
		if (!row) return;
		if (row.offsetTop < list.scrollTop) list.scrollTop = row.offsetTop;
		else if (row.offsetTop + row.offsetHeight > list.scrollTop + list.clientHeight)
			list.scrollTop = row.offsetTop + row.offsetHeight - list.clientHeight;
	});
	const action = $derived(
		status === 'playing'
			? 'Pause'
			: status === 'loading'
				? 'Cancel'
				: status === 'error'
					? 'Retry'
					: 'Play'
	);
	function time(seconds: number) {
		return `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, '0')}`;
	}
</script>

<div class="album size-full">
	<div class="sleeve">
		<div class="art">
			{#if cover && cover !== broken}
				<img
					src={cover}
					alt=""
					class="size-full object-cover"
					referrerpolicy="no-referrer"
					onerror={() => (broken = cover)}
				/>
			{:else}
				<Icon img={Disc3} class="size-1/2 opacity-50" />
			{/if}
		</div>
		<div class="identity min-w-0">
			<div class="edition flex min-h-6 items-center justify-between gap-2 text-xs tabular-nums">
				<span class="truncate">
					{#if preview}{preview.edition}{:else}
						{tracks.length}
						{tracks.length === 1 ? 'track' : 'tracks'}{total ? ` · ${time(total)}` : ''}
					{/if}
				</span>
				{#if item}<a
						class="inline-flex min-h-6 shrink-0 items-center gap-0.5 hover:underline"
						href={safeHref(item.href)}
						target="_blank"
						rel="noreferrer"
					>
						plyr.fm <Icon img={ArrowUpRight} size={14} />
					</a>{/if}
			</div>
			<strong class="line-clamp-2 wrap-anywhere" class:long={title.length > 14}>{title}</strong>
			{#if preview?.artist}
				<span class="artist block truncate">{preview.artist}</span>
			{:else if artists.length}
				<span class="artist block truncate">
					{artists.length > 2 ? 'Various artists' : artists.join(' · ')}
				</span>
			{/if}
		</div>
		{#if preview}
			<div class="transport preview text-sm">
				{#if preview.failed}
					<button type="button" class="fallback" onclick={loadFrame}>Load plyr.fm player</button>
				{:else}
					<span role="status">Loading plyr.fm…</span>
				{/if}
			</div>
		{:else if item && player}
			<div class="tracks" bind:this={list} role="group" aria-label="Tracks">
				{#each tracks as track, i (i)}
					{@const current = active && i === index}
					<button
						type="button"
						class="track"
						bind:this={rows[i]}
						aria-current={current || undefined}
						aria-label={`${current ? action : 'Play'} ${track.title}${track.artist ? ` by ${track.artist}` : ''}`}
						onclick={() => player.toggle(item, i)}
					>
						<span class="number">
							{#if current}<Icon
									img={status === 'playing' ? Pause : Play}
									fill="currentColor"
									size={13}
								/>{:else}{String(i + 1).padStart(2, '0')}{/if}
						</span>
						<span class="min-w-0 flex-1">
							<span class="line-clamp-2 wrap-anywhere">{track.title}</span>
							{#if artists.length > 2 && track.artist}<small class="block truncate opacity-75">
									{track.artist}
								</small>{/if}
						</span>
						{#if track.duration}<span class="time">{time(track.duration)}</span>{/if}
					</button>
				{/each}
			</div>
			<div class="transport">
				{#if tracks.length > 1}
					<button
						type="button"
						aria-label="Previous track"
						disabled={!index}
						onclick={() => player.toggle(item, index - 1)}
					>
						<Icon img={SkipBack} size={16} fill="currentColor" />
					</button>
				{/if}
				<button
					type="button"
					class="play"
					aria-label={`${action} ${song.title}`}
					onclick={() => player.toggle(item, index)}
				>
					<Icon
						img={status === 'loading' ? LoaderCircle : status === 'playing' ? Pause : Play}
						fill={status === 'loading' ? 'none' : 'currentColor'}
						size={18}
					/>
				</button>
				{#if tracks.length > 1}
					<button
						type="button"
						aria-label="Next track"
						disabled={index === tracks.length - 1}
						onclick={() => player.toggle(item, index + 1)}
					>
						<Icon img={SkipForward} size={16} fill="currentColor" />
					</button>
				{/if}
				{#if status === 'error'}
					<button type="button" class="fallback" onclick={loadFrame}>Load plyr.fm player</button>
					<span role="alert" class="sr-only">Playback failed</span>
				{:else}
					<input
						type="range"
						aria-label={`Seek ${song.title}`}
						min="0"
						max={duration || 1}
						value={elapsed}
						step="0.1"
						disabled={!active || !player.duration}
						aria-valuetext={`${time(elapsed)}${duration ? ` of ${time(duration)}` : ''}`}
						oninput={(event) => player.seek(event.currentTarget.valueAsNumber)}
						style={cellStyle({ '--progress': `${duration ? (100 * elapsed) / duration : 0}%` })}
					/>
					<span class="time" aria-hidden="true">{time(elapsed)}</span>
				{/if}
			</div>
		{/if}
	</div>
</div>

<style>
	.album {
		container: album / size;
	}
	.sleeve {
		--pad: clamp(12px, 5cqmin, 32px);
		--gap: clamp(8px, 3cqmin, 20px);
		display: grid;
		grid-template:
			'art identity' auto 'tracks tracks' minmax(0, 1fr)
			'transport transport' auto / min(31cqw, 30cqh) 1fr;
		align-items: center;
		height: 100%;
		gap: var(--gap);
		padding: var(--pad);
		line-height: 1.25;
		font-size: clamp(14px, 3.6cqmin, 17px);
	}
	.art {
		grid-area: art;
		display: grid;
		place-items: center;
		aspect-ratio: 1;
		width: 100%;
		background: color-mix(in srgb, currentColor 8%, transparent);
	}
	.identity {
		grid-area: identity;
	}
	.edition {
		margin-bottom: 0.4em;
		opacity: 0.8;
	}
	strong {
		font-family: var(--theme-font-heading);
		font-weight: var(--theme-heading-weight);
		font-size: clamp(22px, 9cqmin, 56px);
		letter-spacing: var(--theme-heading-tracking);
		line-height: 1.1;
	}
	.artist {
		margin-top: 0.35em;
		opacity: 0.8;
	}
	strong.long {
		font-size: clamp(18px, 6.8cqmin, 36px);
	}
	.tracks {
		position: relative;
		grid-area: tracks;
		max-height: 100%;
		min-width: 0;
		overflow: auto;
		scrollbar-width: thin;
	}
	.track {
		display: flex;
		align-items: center;
		gap: 0.65em;
		width: 100%;
		padding: clamp(7px, 2.5cqh, 15px) 2px;
		text-align: left;
		border-top: 1px solid color-mix(in srgb, currentColor 15%, transparent);
	}
	.track[aria-current='true'] {
		font-weight: 650;
	}
	.number,
	.time {
		opacity: 0.72;
		font-size: 0.85em;
		font-variant-numeric: tabular-nums;
	}
	.number {
		width: 1.6em;
	}
	.transport {
		grid-area: transport;
		display: flex;
		align-items: center;
		gap: 4px;
		min-width: 0;
	}
	button,
	input {
		cursor: pointer;
	}
	button:disabled {
		opacity: 0.35;
		cursor: default;
	}
	:is(button, a, input):focus-visible {
		outline: 2px solid currentColor;
		outline-offset: -2px;
	}
	.transport button {
		display: grid;
		place-items: center;
		width: clamp(26px, 9cqmin, 44px);
		aspect-ratio: 1;
		border-radius: 100%;
	}
	.transport.preview {
		min-height: clamp(32px, 12cqmin, 54px);
	}
	.transport .play {
		width: clamp(32px, 12cqmin, 54px);
		background: var(--theme-button-bg);
		color: var(--theme-button-text);
	}
	:global([data-card-surface='accent']) .transport .play {
		background: var(--c-text);
		color: var(--c-bg);
	}
	.transport .fallback {
		flex: 1;
		aspect-ratio: auto;
		min-height: 24px;
		font-size: 0.8em;
		text-decoration: underline;
		border-radius: 0;
	}
	input {
		flex: 1;
		min-width: 0;
		margin: 0 0.5em;
		height: 28px;
		appearance: none;
		color: inherit;
		background: linear-gradient(
				to right,
				currentColor var(--progress),
				color-mix(in srgb, currentColor 22%, transparent) var(--progress)
			)
			center / 100% 3px no-repeat;
	}
	input:disabled {
		cursor: default;
	}
	input::-webkit-slider-thumb {
		appearance: none;
		width: 10px;
		height: 10px;
		background: currentColor;
		border-radius: 100%;
	}
	input::-moz-range-thumb {
		width: 10px;
		height: 10px;
		background: currentColor;
		border: 0;
		border-radius: 100%;
	}
	@media (hover: hover) {
		.track:hover,
		.transport button:enabled:not(.play):hover {
			background-color: color-mix(in srgb, currentColor 6%, transparent);
		}
	}
	@container album (min-width: 560px) and (min-aspect-ratio: 3/2) {
		.sleeve {
			grid-template:
				'art identity' auto 'art tracks' minmax(0, 1fr) 'art transport' auto / min(100cqh, 50cqw)
				minmax(0, 1fr);
			column-gap: clamp(16px, 4cqw, 48px);
			padding-left: 0;
			padding-right: clamp(16px, 4cqw, 48px);
		}
		.art {
			min-height: 0;
		}
		strong {
			font-size: clamp(28px, 12cqh, 64px);
		}
	}
	@container album ((min-height: 460px) and (max-aspect-ratio: 1/1)) or ((max-width: 255px) and (min-height: 320px)) {
		.sleeve {
			grid-template:
				'art' min(68cqw, 38cqh) 'identity' auto 'tracks' minmax(0, 1fr)
				'transport' auto / minmax(0, 1fr);
		}
		.art {
			width: auto;
			height: 100%;
			justify-self: center;
		}
	}
	@container album (max-width: 255px) or (max-height: 230px) {
		.sleeve {
			--gap: 6px;
			--pad: 9px;
			font-size: 13px;
		}
		strong,
		strong.long {
			font-size: 17px;
			-webkit-line-clamp: 1;
			line-clamp: 1;
		}
		.edition,
		.transport .time {
			display: none;
		}
		.track {
			padding-block: 6px;
		}
	}
	@container album (max-width: 145px) or (max-height: 155px) {
		.sleeve {
			grid-template: 'identity' auto 'tracks' minmax(0, 1fr) 'transport' auto / minmax(0, 1fr);
		}
		.art,
		.number,
		.transport button:not(.play, .fallback),
		.artist {
			display: none;
		}
	}
</style>
