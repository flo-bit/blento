<script lang="ts">
	import type { CardViewProps } from '@atmo-dev/kit/page';
	import { onMount } from 'svelte';
	import { getPageHost, type CardData } from '../../context.ts';
	import { isUpcoming } from '../../upcoming.ts';
	import { useNow } from '../event/clock.svelte.ts';
	import FeedExample from '../articles/FeedExample.svelte';
	import Invite from '../event/Invite.svelte';
	import { toInvite } from '../event/invite.ts';
	import Pager from '../fit/Pager.svelte';
	import { nodeFor } from '../live.svelte.ts';
	import LiveStatus from '../LiveStatus.svelte';
	import * as loads from '../loads.ts';

	// `data.loaded`: every event `load` read, soonest first. Read again in the browser on mount,
	// so a new event shows before the stored page is renewed (as before).
	//
	// The card pages sideways through whole invitations instead of scrolling. Auto shows one
	// invitation a page, and compact rows once the card is tall; List is always rows; Split,
	// Poster and Ticket are one invitation a page in that look. An event that ends leaves the
	// card at the next minute, and the next one takes its place.
	let { data, editing }: CardViewProps<CardData> = $props();
	const host = getPageHost();
	const did = host.did;
	const settings = $derived(data?.settings ?? {});
	const look = $derived(String(settings.look ?? 'auto'));

	let pending = $state(true);
	let failed = $state(false);
	type Entry = Record<string, unknown> & { rkey: string; startsAt?: string; endsAt?: string };

	// svelte-ignore state_referenced_locally
	let events = $state((data?.loaded as { events?: Entry[] } | undefined)?.events);

	// "Upcoming" by the time it is shown, never by the time the page was rendered: until then the
	// card shows its loading state, and the page's HTML is the same whenever it is rendered.
	const now = useNow(() => !editing && !guest);
	const upcoming = $derived(
		now.value === undefined
			? []
			: (events ?? [])
					.filter((entry) => isUpcoming(entry, now.value!))
					.flatMap((entry) => {
						const invite = toInvite(entry, did, String(entry.rkey), (owner, blob) =>
							host.blobUrl(owner, blob, { format: 'jpeg' })
						);
						return invite ? [invite] : [];
					})
	);

	const guest = did === 'did:example:atmo-guest';
	onMount(() => {
		if (guest) pending = false;
		else void refreshEvents();
	});

	let isOwner = $derived(host.isOwner?.() ?? false);
	async function refreshEvents() {
		pending = true;
		failed = false;
		try {
			const sources = host.liveSources?.();
			if (!sources) return;
			const result = await loads.upcomingEvents(nodeFor('upcomingEvents', settings, did), sources);
			// An empty result supersedes the stored list, including deleted events.
			if (result) events = result.events as Entry[];
			else failed = true;
		} catch {
			// A failed refresh must not erase the last successfully loaded events.
			failed = true;
		} finally {
			pending = false;
		}
	}
	const tool =
		'bg-base-100/90 hover:bg-base-200 dark:bg-base-800/90 dark:hover:bg-base-700 text-base-700 dark:text-base-300 flex size-7 cursor-pointer items-center justify-center rounded-lg backdrop-blur transition-colors disabled:opacity-50';
</script>

<div class={['events relative h-full', `look-${look}`, settings.label && 'pt-8']}>
	{#if upcoming.length > 0}
		<Pager label="Upcoming events">
			{#each upcoming as invite (invite.key)}
				<div role="listitem" class="min-h-0 min-w-0">
					<Invite {invite} look={look === 'list' ? 'ticket' : look} now={now.value} />
				</div>
			{/each}
		</Pager>
	{:else if failed}
		<LiveStatus pending={false} loading="Loading events…" unavailable="Events unavailable" />
	{:else if editing && ((!events && guest) || (events && now.value !== undefined && !pending))}
		<FeedExample
			kind="events"
			{look}
			hint={guest ? 'Sign in to show your events' : 'No upcoming events'}
		/>
	{:else if (events || guest) && now.value !== undefined}
		<div class="flex h-full items-center justify-center text-center text-sm opacity-75">
			No upcoming events
		</div>
	{:else}
		<LiveStatus {pending} loading="Loading events…" unavailable="Events unavailable" />
	{/if}
	{#if isOwner && !editing}
		<div class="absolute top-2 right-2 z-50 flex items-center gap-1">
			<button
				type="button"
				onclick={refreshEvents}
				disabled={pending}
				title="Refresh events"
				aria-label="Refresh events"
				class={tool}
			>
				<svg
					xmlns="http://www.w3.org/2000/svg"
					fill="none"
					viewBox="0 0 24 24"
					stroke-width="2"
					stroke="currentColor"
					class="size-4"
					aria-hidden="true"
				>
					<path
						stroke-linecap="round"
						stroke-linejoin="round"
						d="M16.023 9.348h4.992v-.001M2.985 19.644v-4.992m0 0h4.992m-4.992 0 3.181 3.183a8.25 8.25 0 0 0 13.803-3.7M4.031 9.865a8.25 8.25 0 0 1 13.803-3.7l3.181 3.182M20.016 4.657v4.992"
					/>
				</svg>
			</button>
			<a
				href="/event/create"
				target="_blank"
				rel="noopener"
				title="Create new event"
				aria-label="Create new event"
				class={tool}
			>
				<svg
					xmlns="http://www.w3.org/2000/svg"
					fill="none"
					viewBox="0 0 24 24"
					stroke-width="2"
					stroke="currentColor"
					class="size-4"
					aria-hidden="true"
				>
					<path stroke-linecap="round" stroke-linejoin="round" d="M12 4.5v15m7.5-7.5h-15" />
				</svg>
			</a>
		</div>
	{/if}
</div>

<style>
	/* One invitation a page; rows of whole invitations where the look or the height asks. */
	.events {
		--pager-row: 100%;
	}
	.look-list {
		--pager-row: 4.75rem;
	}
	.events [role='listitem'] {
		box-shadow: 0 1px 0 0 color-mix(in srgb, currentColor 10%, transparent);
	}
	@container pager (height >= 22rem) {
		.look-auto :global(.scroller) {
			--pager-row: 6.5rem;
		}
	}
</style>
