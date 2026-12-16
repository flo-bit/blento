<script lang="ts">
	import { onMount } from 'svelte';
	import type { Track } from './tracks.ts';

	let { cover, tracks }: { cover: HTMLButtonElement | null; tracks: Track[] } = $props();
	let audio: HTMLAudioElement;
	let index = $state(0);
	let playing = $state(false);
	let failed = $state(false);
	let elapsed = $state(0);
	let duration = $state(0);
	const current = $derived(tracks[index]);
	const clock = (s: number) =>
		`${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;

	function toggle(next: number) {
		if (next === index && !audio.paused) {
			audio.pause();
			return;
		}
		if (next !== index || !audio.src || failed) {
			index = next;
			failed = false;
			elapsed = duration = 0;
			audio.src = tracks[next].src;
		}
		// Play within the click, not a reactive effect. Switching or pausing
		// during load legitimately aborts the previous request.
		audio.play().catch((error) => {
			if (error.name !== 'AbortError' && index === next) failed = true;
		});
	}

	onMount(() => {
		const controller = new AbortController();
		const { signal } = controller;
		const label = cover?.ariaLabel;
		cover?.addEventListener(
			'click',
			(event) => {
				event.stopImmediatePropagation();
				toggle(index);
			},
			{ capture: true, signal }
		);
		tracks.forEach(({ row }, i) => {
			row.role = 'button';
			row.dataset.track = '';
			row.addEventListener(
				'click',
				(event) => {
					if (
						event.defaultPrevented ||
						event.button ||
						event.metaKey ||
						event.ctrlKey ||
						event.shiftKey ||
						event.altKey
					)
						return;
					event.preventDefault();
					toggle(i);
				},
				{ signal }
			);
			row.addEventListener(
				'keydown',
				(event) => {
					if (event.key !== ' ') return;
					event.preventDefault();
					if (!event.repeat) toggle(i);
				},
				{ signal }
			);
		});
		return () => {
			controller.abort();
			audio.pause();
			audio.removeAttribute('src');
			audio.load();
			if (cover) cover.ariaLabel = label ?? null;
			for (const { row } of tracks) {
				row.role = row.ariaLabel = row.ariaCurrent = null;
				delete row.dataset.track;
				delete row.dataset.playing;
			}
		};
	});

	$effect(() => {
		for (const { row, title } of tracks) {
			const selected = row === current.row;
			row.ariaCurrent = selected ? 'true' : null;
			row.toggleAttribute('data-playing', selected && playing);
			row.ariaLabel = `${selected && playing ? 'Pause' : 'Play'} ${title}`;
		}
		if (cover) cover.ariaLabel = current.row.ariaLabel;
	});
</script>

<svelte:window onpagehide={() => audio.pause()} />
<audio
	bind:this={audio}
	preload="none"
	onplay={() => (playing = true)}
	onpause={() => (playing = false)}
	onerror={() => {
		failed = true;
		playing = false;
	}}
	ondurationchange={() => (duration = Number.isFinite(audio.duration) ? audio.duration : 0)}
	ontimeupdate={() => (elapsed = audio.currentTime)}
	onended={() => {
		if (index + 1 < tracks.length) toggle(index + 1);
	}}
></audio>
{#if cover}
	<svg aria-hidden="true" class="spindle" viewBox="0 0 32 32">
		<path d={playing ? 'M10 9h4v14h-4zM18 9h4v14h-4z' : 'M11 8.5 24 16 11 23.5Z'} />
	</svg>
{/if}
{#if failed || duration > 0}
	<div class="transport" class:overlay={!!cover}>
		{#if failed}
			<span role="alert">Couldn’t play {current.title}. Try again.</span>
		{:else}
			<span>{current.title}</span>
			<input
				type="range"
				min="0"
				max={duration}
				step="0.1"
				value={elapsed}
				aria-label="Seek {current.title}"
				aria-valuetext="{clock(elapsed)} of {clock(duration)}"
				oninput={(event) => (audio.currentTime = event.currentTarget.valueAsNumber)}
			/>
			{clock(elapsed)} / {clock(duration)}
		{/if}
	</div>
{/if}

<style>
	.spindle {
		position: absolute;
		inset: 0;
		margin: auto;
		width: 14.5%;
		border-radius: 50%;
		background: #f3e8d1;
		fill: #141210;
		pointer-events: none;
	}
	.transport {
		display: flex;
		align-items: center;
		gap: 0.8em;
		padding-inline: 5%;
		font:
			500 0.8125rem/1.3 system-ui,
			sans-serif;
		font-variant-numeric: tabular-nums;
		white-space: nowrap;
	}
	.overlay {
		position: absolute;
		inset: auto 0 0;
		padding-block: 8% 2%;
		background: linear-gradient(transparent, #000b 60%);
		color: white;
		pointer-events: none;
	}
	span {
		overflow: hidden;
		text-overflow: ellipsis;
	}
	input {
		flex: 1 0 30%;
		min-width: 0;
		height: 2.75rem;
		cursor: pointer;
		accent-color: currentColor;
		pointer-events: auto;
	}
</style>
