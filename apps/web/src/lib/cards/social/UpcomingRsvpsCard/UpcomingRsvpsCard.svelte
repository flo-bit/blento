<script lang="ts">
	import { onMount } from 'svelte';
	import { isUpcoming } from '#lib/events/upcoming.ts';
	import FeedExample from '#lib/page/cards/articles/FeedExample.svelte';
	import Badge from '#lib/page/components/Badge.svelte';
	import {
		getAdditionalUserData,
		getDidContext,
		getHandleContext
	} from '#lib/website/data/context.ts';
	import type { ContentComponentProps } from '../../types';
	import { UpcomingRsvpsCardDefinition } from '.';
	import type { ResolvedRsvp } from '#lib/events/fetch-attendees.ts';
	import { qrOverlay } from '#lib/components/qr/qrOverlay.svelte.ts';

	let { item, isEditing }: ContentComponentProps = $props();

	let isLoaded = $state(false);
	const data = getAdditionalUserData();
	const did = getDidContext();
	const guest = did === 'did:example:atmo-guest';
	let failed = $state(false);
	const handle = getHandleContext();

	let rsvps = $state<ResolvedRsvp[]>(
		((data['upcomingRsvps'] as { rsvps?: ResolvedRsvp[] })?.rsvps ?? []) as ResolvedRsvp[]
	);

	// "Upcoming" by the time it is shown, never by the time the page was rendered: until then the
	// card shows its loading state, and the page's HTML is the same whenever it is rendered.
	let now = $state<number | undefined>(undefined);
	const upcoming = $derived(
		now === undefined ? [] : rsvps.filter((entry) => isUpcoming(entry.event, now!))
	);

	onMount(() => {
		if (guest) return;
		now = Date.now();
		const timer = setInterval(() => (now = Date.now()), 60_000);
		return () => clearInterval(timer);
	});

	onMount(async () => {
		if (guest) return;
		try {
			const loaded = await UpcomingRsvpsCardDefinition.loadData?.([item], {
				did,
				handle
			});
			const result = loaded as { rsvps?: ResolvedRsvp[] } | undefined;
			if (result) {
				rsvps = result.rsvps ?? [];
				data['upcomingRsvps'] = { rsvps };
			} else failed = true;
		} catch {
			failed = true;
		}

		isLoaded = true;
	});

	function formatDate(dateStr: string): string {
		const date = new Date(dateStr);
		return date.toLocaleDateString('en-US', {
			weekday: 'short',
			month: 'short',
			day: 'numeric'
		});
	}

	function formatTime(dateStr: string): string {
		const date = new Date(dateStr);
		return date.toLocaleTimeString('en-US', {
			hour: 'numeric',
			minute: '2-digit'
		});
	}
</script>

<div class="flex h-full flex-col overflow-hidden p-4">
	<div class="mb-3 flex items-center gap-2">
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
					d="M9 12.75 11.25 15 15 9.75M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0Z"
				/>
			</svg>
		</div>
		<span class="text-base-900 dark:text-base-50 text-sm font-semibold">RSVPs</span>
	</div>

	<div class="flex-1 overflow-y-auto">
		{#if upcoming.length > 0}
			<div class="flex flex-col gap-2">
				{#each upcoming as rsvp, i (`${rsvp.eventUri}-${i}`)}
					<a
						href="https://atmo.rsvp/p/{rsvp.hostDid}/e/{rsvp.rkey}"
						target="_blank"
						class="hover:bg-base-100 dark:hover:bg-base-800 accent:hover:bg-accent-400/20 flex flex-col gap-1 rounded-lg p-2 transition-colors"
						use:qrOverlay={{ context: { title: rsvp.event.name } }}
					>
						<div class="flex items-center gap-2">
							<span class="text-base-900 dark:text-base-50 line-clamp-1 flex-1 text-sm font-medium">
								{rsvp.event.name}
							</span>
							<Badge size="sm" color={rsvp.status === 'going' ? 'green' : 'amber'}>
								<span class="accent:text-base-900">
									{rsvp.status === 'going' ? 'Going' : 'Interested'}
								</span>
							</Badge>
						</div>
						<div
							class="text-base-500 dark:text-base-400 accent:text-base-800 flex items-center gap-1 text-xs"
						>
							<svg
								xmlns="http://www.w3.org/2000/svg"
								fill="none"
								viewBox="0 0 24 24"
								stroke-width="1.5"
								stroke="currentColor"
								class="size-3 shrink-0"
							>
								<path
									stroke-linecap="round"
									stroke-linejoin="round"
									d="M12 6v6h4.5m4.5 0a9 9 0 1 1-18 0 9 9 0 0 1 18 0Z"
								/>
							</svg>
							<span>{formatDate(rsvp.event.startsAt)} at {formatTime(rsvp.event.startsAt)}</span>
						</div>
						{#if rsvp.hostProfile}
							<div
								class="text-base-500 dark:text-base-400 accent:text-base-800 flex items-center gap-1 text-xs"
							>
								<svg
									xmlns="http://www.w3.org/2000/svg"
									fill="none"
									viewBox="0 0 24 24"
									stroke-width="1.5"
									stroke="currentColor"
									class="size-3 shrink-0"
								>
									<path
										stroke-linecap="round"
										stroke-linejoin="round"
										d="M15.75 6a3.75 3.75 0 1 1-7.5 0 3.75 3.75 0 0 1 7.5 0ZM4.501 20.118a7.5 7.5 0 0 1 14.998 0A17.933 17.933 0 0 1 12 21.75c-2.676 0-5.216-.584-7.499-1.632Z"
									/>
								</svg>
								<span class="truncate">
									{rsvp.hostProfile.displayName || rsvp.hostProfile.handle}
								</span>
							</div>
						{/if}
					</a>
				{/each}
			</div>
		{:else if failed}
			<div class="grid h-full place-items-center text-center text-sm">RSVPs unavailable</div>
		{:else if isEditing && (guest || isLoaded)}
			<FeedExample
				kind="events"
				hint={guest ? 'Sign in to show your RSVPs' : 'No upcoming RSVPs'}
			/>
		{:else if guest || (isLoaded && now !== undefined)}
			<div
				class="text-base-500 dark:text-base-400 accent:text-white/60 flex h-full items-center justify-center text-center text-sm"
			>
				No upcoming RSVPs
			</div>
		{:else}
			<div
				class="text-base-500 dark:text-base-400 accent:text-white/60 flex h-full items-center justify-center text-center text-sm"
			>
				Loading RSVPs...
			</div>
		{/if}
	</div>
</div>
