<script lang="ts">
	import type { CardViewProps } from '@atmo-dev/kit/page';
	import LiveStatus from '../LiveStatus.svelte';
	import Badge from '../../components/Badge.svelte';
	import Button from '../../components/Button.svelte';
	import { getPageHost, noAction, type CardData } from '../../context.ts';
	import { safeHref, safeSrc } from '../../safe.ts';
	import { nodeFor, useLive } from '../live.svelte.ts';
	import * as loads from '../loads.ts';
	import type { EventData } from './types.ts';

	// `data.loaded`: the event record `load` read; in the browser only when the render had none.
	let { data, snapshot }: CardViewProps<CardData> & { snapshot?: import('./invite.ts').Invite } =
		$props();
	const host = getPageHost();
	const qrOverlay = host.qr ?? noAction;
	const settings = $derived(data?.settings ?? {});
	const browser = typeof document !== 'undefined';

	const live = useLive(
		host,
		(sources) => loads.event(nodeFor('event', settings, host.did), sources),
		() => !!data?.loaded || !settings.uri
	);
	let eventData = $derived(
		(snapshot ? { ...snapshot, mode: '', status: '' } : (data?.loaded ?? live.value)) as
			EventData | undefined
	);
	let parsedUri = $derived(parseUri(settings?.uri));

	/** The repository and record key of an event's AT URI. */
	function parseUri(uri: unknown) {
		const match = /^at:\/\/([^/]+)\/[^/]+\/([^/]+)$/.exec(typeof uri === 'string' ? uri : '');
		return match ? { repo: match[1], rkey: match[2] } : null;
	}

	function formatDate(dateStr: string): string {
		const date = new Date(dateStr);
		return date.toLocaleDateString('en-US', {
			timeZone: snapshot?.timezone,
			weekday: 'short',
			month: 'short',
			day: 'numeric',
			year: 'numeric'
		});
	}

	function formatTime(dateStr: string): string {
		const date = new Date(dateStr);
		return date.toLocaleTimeString('en-US', {
			timeZone: snapshot?.timezone,
			timeZoneName: snapshot ? 'short' : undefined,
			hour: 'numeric',
			minute: '2-digit'
		});
	}

	function getModeLabel(mode: string): string {
		if (mode.includes('virtual')) return 'Virtual';
		if (mode.includes('hybrid')) return 'Hybrid';
		if (mode.includes('inperson')) return 'In-Person';
		return 'Event';
	}

	function getModeColor(mode: string): string {
		if (mode.includes('virtual')) return 'blue';
		if (mode.includes('hybrid')) return 'purple';
		if (mode.includes('inperson')) return 'green';
		return 'gray';
	}

	function getLocationString(
		locations:
			| Array<{
					address?: { locality?: string; region?: string; country?: string };
			  }>
			| undefined
	): string | undefined {
		if (!locations || locations.length === 0) return undefined;
		const loc = locations[0]?.address;
		if (!loc) return undefined;

		const parts = [loc.locality, loc.region, loc.country].filter(Boolean);
		return parts.length > 0 ? parts.join(', ') : undefined;
	}

	let eventUrl = $derived(() => {
		if (snapshot) return snapshot.href;
		if (parsedUri) {
			return `https://atmo.rsvp/p/${parsedUri.repo}/e/${parsedUri.rkey}`;
		}
		return '#';
	});

	let location = $derived(snapshot?.venue ?? getLocationString(eventData?.locations));

	let headerImage = $derived(() => {
		if (snapshot?.art) return { url: snapshot.art, alt: snapshot.name };
		if (!eventData?.media || !parsedUri) return null;
		const header = eventData.media.find((m) => m.role === 'header');
		if (!header?.content?.ref?.$link) return null;
		return {
			url: host.blobUrl(parsedUri.repo, header.content as never, { format: 'jpeg' }),
			alt: header.alt || eventData.name
		};
	});

	let showImage = $derived(browser && headerImage());
</script>

<div class="event-card flex h-full flex-col justify-between overflow-hidden p-4">
	{#if eventData}
		<div class="min-w-0 flex-1 overflow-hidden">
			<div class="mb-2 flex items-center justify-between gap-2">
				<div class="flex items-center gap-2">
					<div
						class="bg-base-100 border-base-300 accent:bg-accent-100/50 accent:border-accent-200 dark:border-base-800 dark:bg-base-900 flex size-8 shrink-0 items-center justify-center rounded-xl border"
					>
						<svg
							xmlns="http://www.w3.org/2000/svg"
							fill="none"
							viewBox="0 0 24 24"
							stroke-width="1.5"
							stroke="currentColor"
							class="size-4"
						>
							<path
								stroke-linecap="round"
								stroke-linejoin="round"
								d="M6.75 3v2.25M17.25 3v2.25M3 18.75V7.5a2.25 2.25 0 0 1 2.25-2.25h13.5A2.25 2.25 0 0 1 21 7.5v11.25m-18 0A2.25 2.25 0 0 0 5.25 21h13.5A2.25 2.25 0 0 0 21 18.75m-18 0v-7.5A2.25 2.25 0 0 1 5.25 9h13.5A2.25 2.25 0 0 1 21 11.25v7.5"
							></path>
						</svg>
					</div>
					<Badge size="sm" color={getModeColor(eventData.mode)}>
						<span class="accent:text-base-900">{getModeLabel(eventData.mode)}</span>
					</Badge>
				</div>

				{#if eventUrl()}<div class="event-action z-50">
						<Button href={safeHref(eventUrl())} target="_blank">View event</Button>
					</div>{/if}
			</div>

			<h3 class="text-base-900 dark:text-base-50 mb-2 line-clamp-2 text-lg leading-tight font-bold">
				{eventData.name}
			</h3>

			<div class="text-base-600 dark:text-base-400 accent:text-base-800 mb-2 text-sm">
				<div class="flex items-center gap-1">
					<svg
						xmlns="http://www.w3.org/2000/svg"
						fill="none"
						viewBox="0 0 24 24"
						stroke-width="1.5"
						stroke="currentColor"
						class="size-4 shrink-0"
					>
						<path
							stroke-linecap="round"
							stroke-linejoin="round"
							d="M12 6v6h4.5m4.5 0a9 9 0 1 1-18 0 9 9 0 0 1 18 0Z"
						></path>
					</svg>
					<span class="truncate">
						{formatDate(eventData.startsAt)} at {formatTime(eventData.startsAt)}
						{#if eventData.endsAt}
							- {formatDate(eventData.endsAt)}
						{/if}
					</span>
				</div>
			</div>

			{#if location}
				<div
					class="text-base-600 dark:text-base-400 accent:text-base-800 mb-2 flex items-center gap-1 text-sm"
				>
					<svg
						xmlns="http://www.w3.org/2000/svg"
						fill="none"
						viewBox="0 0 24 24"
						stroke-width="1.5"
						stroke="currentColor"
						class="size-4 shrink-0"
					>
						<path
							stroke-linecap="round"
							stroke-linejoin="round"
							d="M15 10.5a3 3 0 1 1-6 0 3 3 0 0 1 6 0Z"
						></path>
						<path
							stroke-linecap="round"
							stroke-linejoin="round"
							d="M19.5 10.5c0 7.142-7.5 11.25-7.5 11.25S4.5 17.642 4.5 10.5a7.5 7.5 0 1 1 15 0Z"
						></path>
					</svg>
					<span class="truncate">{location}</span>
				</div>
			{/if}

			{#if eventData.description}
				<p
					class="event-description text-base-500 dark:text-base-400 accent:text-base-900 mb-3 line-clamp-3 text-sm"
				>
					{eventData.description}
				</p>
			{/if}
		</div>

		{#if showImage}
			{@const img = headerImage()}
			{#if img}
				<img
					src={safeSrc(img.url)}
					alt={img.alt}
					class="event-image mt-3 aspect-3/1 w-full rounded-xl object-cover"
				/>
			{/if}
		{/if}

		{#if eventUrl()}<a
				href={safeHref(eventUrl())}
				target="_blank"
				class="absolute inset-0 h-full w-full"
				use:qrOverlay={{
					context: {
						title: eventData?.name ?? ''
					}
				}}
			>
				<span class="sr-only">View event</span>
			</a>{/if}
	{:else}
		<LiveStatus pending={live.pending} loading="Loading event…" unavailable="Event unavailable" />
	{/if}
</div>

<style>
	.event-action,
	.event-description,
	.event-image {
		display: none;
	}

	@container card (width >= 18rem) {
		.event-action {
			display: inline-flex;
		}
	}

	@container card (height >= 12rem) {
		.event-description {
			display: block;
		}
	}

	@container card (height >= 15rem) {
		.event-image {
			display: block;
		}
	}
</style>
