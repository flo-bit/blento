<script lang="ts">
	import type { CardViewProps } from '@atmo-dev/kit/page';
	import type { Component } from 'svelte';
	import { onMount } from 'svelte';
	import { Modal } from '@atmo-dev/kit';
	import RelativeTime from '../../components/RelativeTime.svelte';
	import { getPageHost, noAction, type CardData } from '../../context.ts';
	import { safeHref, safeSrc } from '../../safe.ts';
	import MediaExample from '../music/MediaExample.svelte';
	import LiveStatus from '../LiveStatus.svelte';
	import { nodeFor, useLive } from '../live.svelte.ts';
	import * as loads from '../loads.ts';

	type LatestLivestream = { createdAt: string; title: string; thumb?: string; href: string };

	// `data.loaded`: the latest stream `load` read. Whether it is live now is minute-level data,
	// read in the browser only (`live`, planning/page-cache.md §7.4).
	//
	// The card says only what it knows. Live: stream.place reports a segment within five minutes.
	// Otherwise the stream is the last one, with when it started; while the answer is out, or if
	// it never comes, there is no state at all. It never claims a replay, a schedule or an
	// audience: the record holds none. Watching here is one explicit step, and only while live.
	let { data, editing }: CardViewProps<CardData> = $props();
	const host = getPageHost();
	const qr = host.qr ?? noAction;
	const did = host.did;
	const guest = did === 'did:example:atmo-guest';
	const settings = $derived(data?.settings ?? {});
	const look = $derived(String(settings.look ?? 'auto'));

	const live = useLive(
		host,
		(sources) =>
			loads.latestLivestream(nodeFor('latestLivestream', settings, did), sources, (blob) =>
				host.blobUrl(did, blob)
			),
		() => guest || !!data?.loaded
	);
	const stream = $derived((data?.loaded ?? live.value) as LatestLivestream | undefined);
	const started = $derived.by(() => {
		const time = Date.parse(stream?.createdAt ?? '');
		return Number.isNaN(time) ? undefined : time;
	});
	const poster = $derived(look === 'compact' ? undefined : safeSrc(stream?.thumb));
	// Live or not is asked here, when the card is shown: the page's HTML does not know it.
	let online = $state<boolean | undefined>(undefined);

	onMount(async () => {
		if (guest || editing) return;
		const sources = host.liveSources?.();
		if (!sources) return;
		// eslint-disable-next-line no-restricted-properties -- after mount, in the browser
		online = await loads.isLive(sources, Date.now()).catch(() => undefined);
	});

	// Kit's player, loaded and mounted only after the visitor asks for it, and gone on close.
	let Player = $state<Component<Record<string, unknown>>>();
	let watching = $state(false);
	let trigger = $state<HTMLElement>();
	async function watch(event: MouseEvent) {
		trigger = event.currentTarget as HTMLElement;
		try {
			Player ??= (await import('@atmo-dev/kit/streamplace')).StreamPlayer as never;
			watching = true;
		} catch {
			// No player: the link to the stream is still there.
		}
	}
</script>

{#if stream}
	<div
		class={[
			'frame',
			poster && 'photo',
			online && 'live',
			look === 'compact' && 'compact',
			settings.label && 'pt-8'
		]}
	>
		{#if poster}
			<img alt="" src={safeSrc(poster)} loading="lazy" />
		{:else}
			<svg
				aria-hidden="true"
				viewBox="0 0 80 80"
				class="signal text-accent-600 dark:text-accent-300"
				fill="none"
				stroke="currentColor"
				stroke-width="4"
				stroke-linecap="round"
			>
				<circle cx="40" cy="40" r="5" fill="currentColor" />
				<path
					d="M28 27a18 18 0 0 0 0 26 M52 27a18 18 0 0 1 0 26 M20 19a29 29 0 0 0 0 42 M60 19a29 29 0 0 1 0 42"
				/>
			</svg>
		{/if}
		<span class="bar">
			{#if online}
				<span class="status">Live</span>
			{:else if online === false}
				<span class="status">Last stream</span>
			{/if}
			{#if started}
				<span class="detail">
					{online ? 'Started' : ''}
					<RelativeTime date={started} locale="en-US" /> ago
				</span>
			{/if}
		</span>
		<span class="copy">
			<a
				class="title focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-current"
				href={safeHref(stream.href)}
				target="_blank"
				rel="noopener noreferrer"
				use:qr={{ context: { title: stream.title || 'Livestream' } }}
			>
				<strong>{stream.title || 'Livestream'}</strong>
				<span class="sr-only">on stream.place</span>
			</a>
			{#if online}
				<button
					type="button"
					class="watch focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-current"
					aria-haspopup="dialog"
					onclick={watch}
				>
					Watch here
				</button>
			{/if}
		</span>
	</div>
	{#if watching && Player}
		<Modal
			bind:open={watching}
			title={stream.title || 'Livestream'}
			aria-describedby={undefined}
			class="max-w-4xl overflow-hidden bg-black p-0 sm:p-0 [&>header]:absolute [&>header]:top-3 [&>header]:right-4 [&>header]:z-10 [&>header]:mb-0 [&>header>button]:bg-black/55 [&>header>button]:text-white [&>header>div]:sr-only"
			onCloseAutoFocus={(event) => {
				event.preventDefault();
				trigger?.focus({ preventScroll: true });
			}}
		>
			<div class="aspect-video max-h-[calc(100dvh-3rem)] w-full">
				<Player user={did} live autoplay={false} shortcuts="focus" title={stream.title} />
			</div>
		</Modal>
	{/if}
{:else if guest && editing}
	<MediaExample layout="stream" message="Sign in to show your latest stream" />
{:else}
	<LiveStatus
		pending={live.pending}
		loading="Looking for the latest stream…"
		unavailable="No stream to show"
	/>
{/if}

<style>
	.frame {
		--pad: clamp(0.8125rem, 6cqmin, 1.75rem);
		container: broadcast / size;
		position: relative;
		isolation: isolate;
		display: flex;
		flex-direction: column;
		justify-content: space-between;
		height: 100%;
		padding: var(--pad);
		overflow: hidden;
		background: radial-gradient(
			ellipse at 87% 35%,
			color-mix(in srgb, var(--accent-400) 22%, transparent),
			transparent 74%
		);
	}
	.photo {
		background: #151515;
		color: white;
	}
	img,
	.photo::after {
		position: absolute;
		inset: 0;
		z-index: -1;
		width: 100%;
		height: 100%;
		object-fit: cover;
	}
	.photo::after {
		background: linear-gradient(
			rgb(0 0 0 / 0.45),
			transparent 35%,
			rgb(0 0 0 / 0.13) 45%,
			rgb(0 0 0 / 0.93)
		);
		content: '';
		pointer-events: none;
	}
	.signal {
		position: absolute;
		top: 43%;
		right: 0;
		z-index: -1;
		width: min(48cqw, 65cqh);
		transform: translateY(-50%);
		opacity: 0.34;
	}
	.bar {
		display: flex;
		flex-wrap: wrap;
		gap: 0.3125rem;
		align-items: center;
		min-height: 1.6875rem;
		font-size: 0.75rem;
		font-weight: 550;
		line-height: 1;
		font-variant-numeric: tabular-nums;
	}
	.bar span {
		padding: 0.4375rem 0.5625rem;
		border-radius: 0.5rem;
		background: color-mix(in srgb, currentColor 9%, transparent);
		white-space: nowrap;
	}
	.photo .bar span {
		background: rgb(17 17 17 / 0.73);
		backdrop-filter: blur(12px);
	}
	.bar .status {
		font-size: 0.6875rem;
		font-weight: 750;
		letter-spacing: 0.045em;
		text-transform: uppercase;
	}
	.live .bar .status {
		background: #c91b3a;
		color: white;
	}
	.live .status::before {
		display: inline-block;
		width: 6px;
		height: 6px;
		margin-right: 5px;
		border-radius: 100%;
		background: currentColor;
		vertical-align: 2px;
		content: '';
	}
	.copy {
		display: flex;
		flex-wrap: wrap;
		gap: 0.625rem;
		align-items: end;
		justify-content: space-between;
		width: 100%;
	}
	.title {
		min-width: 0;
		color: inherit;
		text-decoration: none;
	}
	/* The whole card opens the stream; the button below sits above this. */
	.title::after {
		position: absolute;
		inset: 0;
		content: '';
	}
	strong {
		display: -webkit-box;
		overflow: hidden;
		overflow-wrap: anywhere;
		font-size: clamp(1.125rem, min(8.5cqw, 14cqh), 2.625rem);
		font-weight: 680;
		line-height: 1.09;
		letter-spacing: -0.032em;
		text-wrap: balance;
		-webkit-box-orient: vertical;
		-webkit-line-clamp: 2;
		line-clamp: 2;
	}
	.watch {
		position: relative;
		flex: none;
		min-height: 2rem;
		padding: 0.375rem 0.75rem;
		border-radius: 999px;
		background: white;
		color: #111;
		font-size: 0.8125rem;
		font-weight: 600;
		cursor: pointer;
	}
	@container broadcast (width < 240px) {
		.bar span {
			padding: 0.3125rem 0.4375rem;
			font-size: 0.6875rem;
		}
		.signal {
			top: 40%;
			width: 70%;
		}
	}
	@container broadcast (height >= 250px) {
		strong {
			-webkit-line-clamp: 3;
			line-clamp: 3;
		}
	}
	@container broadcast (aspect-ratio > 2.45) {
		.photo .copy {
			width: 58%;
		}
		.photo img {
			left: auto;
			width: 66%;
		}
		.photo::after {
			background: linear-gradient(90deg, #151515 34%, transparent 85%);
		}
		strong {
			font-size: clamp(1.125rem, min(5cqw, 13cqh), 2rem);
		}
	}
	@media (prefers-reduced-motion: no-preference) {
		img,
		.signal {
			transition: scale 0.35s;
		}
		.frame:hover :is(img, .signal) {
			scale: 1.035;
		}
	}
</style>
