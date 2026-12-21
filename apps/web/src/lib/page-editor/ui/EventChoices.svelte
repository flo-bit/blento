<script lang="ts">
	import { Button, Input } from '@atmo-dev/kit';
	import { isCanonicalResourceUri } from '@atcute/lexicons/syntax';
	import { untrack } from 'svelte';
	import { eventUri } from '../../page/feed.ts';
	import {
		allowedCard,
		eventFeed,
		type IntegrationTarget,
		type IntegrationChoice
	} from '../integrations.ts';
	import LiveAccount from './LiveAccount.svelte';
	import ActionRow from './ActionRow.svelte';
	import Skeleton from './Skeleton.svelte';
	import EventForm from './EventForm.svelte';
	import { externalEventLink } from '../../page/cards/event/snapshot.ts';
	let {
		owner,
		initial,
		target,
		onchoose
	}: {
		owner?: string;
		initial: string;
		target: IntegrationTarget;
		onchoose: (choice: IntegrationChoice) => void;
	} = $props();
	const entry = $derived(allowedCard(target, 'event'));
	const rsvps = $derived(allowedCard(target, 'upcomingRsvps'));
	let input = $state(untrack(() => initial));
	let error = $state('');
	let draft = $state<string>();
	let did = $state<string>();
	let searching = $state(false);
	let events = $state.raw<Awaited<ReturnType<typeof import('../live.ts').events>>>();
	let failed = $state(false);
	let retry = $state(0);
	const actor = $derived(searching ? undefined : (did ?? owner));
	$effect(() => {
		const account = actor;
		void retry;
		events = undefined;
		failed = false;
		if (!account || !entry) return;
		const controller = new AbortController();
		void import('../live.ts')
			.then((live) => live.events(account, controller.signal))
			.then((result) => {
				if (controller.signal.aborted) return;
				const now = Date.now();
				events = [
					...result.filter((event) => Date.parse(event.date) >= now).reverse(),
					...result.filter((event) => Date.parse(event.date) < now)
				];
			})
			.catch(() => {
				if (!controller.signal.aborted) failed = true;
			});
		return () => controller.abort();
	});
	function choose(value: string) {
		const smoke = /^https:\/\/smokesignal\.events\/(did:[^/?#]+)\/([^/?#]+)\/?$/i.exec(
			value.trim()
		);
		const uri = smoke
			? `at://${smoke[1]}/community.lexicon.calendar.event/${smoke[2]}`
			: eventUri(value);
		if (
			!isCanonicalResourceUri(uri) ||
			!/^at:\/\/[^/]+\/community\.lexicon\.calendar\.event\/[^/]+$/.test(uri) ||
			!entry
		) {
			const url = externalEventLink(value);
			if (url) draft = url;
			else error = 'Enter a public event link without invite codes or parameters.';
			return;
		}
		const [, , repo, , key] = uri.split('/');
		onchoose({
			kind: 'card',
			element: entry,
			settings: { uri, href: `https://atmo.rsvp/p/${repo}/e/${key}` }
		});
	}
	// Automatic lists follow the page's own account, never a searched one.
	const own = $derived(!did || did === owner);
	const feeds = $derived(own && !!owner && target.feeds);
	const date = (value: string) => new Date(value);
</script>

{#if draft !== undefined && entry}
	<EventForm
		source={draft}
		cancel={() => (draft = undefined)}
		save={(settings) => entry && onchoose({ kind: 'card', element: entry, settings })}
	/>
{:else}
	{#if entry}
		<form
			class="flex min-w-0 gap-2"
			onsubmit={(e) => {
				e.preventDefault();
				choose(input);
			}}
		>
			<Input
				aria-label="Event link"
				placeholder="Paste a public event link"
				inputmode="url"
				bind:value={input}
				onpaste={(e) => {
					if (/\s/.test(e.clipboardData?.getData('text').trim() ?? '')) {
						e.preventDefault();
						error = 'Paste one event link.';
					}
				}}
				oninput={() => (error = '')}
			/>
			{#if input.trim()}<Button type="submit" size="sm">
					{eventUri(input).startsWith('at://') ? 'Add event' : 'Review'}
				</Button>{/if}
		</form>
		{#if error}<p role="alert" class="text-sm">{error}</p>{/if}
		<ActionRow label="Create event" hint="Only on this page" onclick={() => (draft = '')} />
	{/if}
	{#if (feeds || rsvps) && own}
		<div class="grid gap-0.5">
			<p class="text-base-500 px-2 text-xs">Updates automatically</p>
			{#if feeds}
				<ActionRow
					label="Next event"
					hint="The soonest event you host"
					onclick={() => onchoose({ kind: 'feed', feed: eventFeed(1) })}
				/>
				<ActionRow
					label="Upcoming events"
					hint="The next 5 events you host"
					onclick={() => onchoose({ kind: 'feed', feed: eventFeed(5) })}
				/>
			{/if}
			{#if rsvps}<ActionRow
					label="My RSVPs"
					hint={owner ? 'Events you’re going to' : 'Shows your RSVPs after sign-in'}
					onclick={() => rsvps && onchoose({ kind: 'card', element: rsvps, settings: {} })}
				/>{/if}
		</div>
	{/if}
	{#if entry}
		<LiveAccount
			{did}
			owner={owner ? 'My account' : undefined}
			onchoose={(id) => (did = id)}
			onsearch={(value) => (searching = value)}
		/>
		{#if actor}
			<div class="grid gap-0.5">
				<p class="text-base-500 px-2 text-xs">Choose an event</p>
				{#if failed}<p role="alert" class="px-2 text-sm">
						Couldn’t load events. <Button variant="ghost" size="sm" onclick={() => retry++}>
							Retry
						</Button>
					</p>
				{:else if !events}<Skeleton rows={3} label="Loading events" />
				{:else}
					{#each events as event (event.uri)}
						{@const when = date(event.date)}
						<ActionRow
							label={event.name}
							hint={when.toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' })}
							onclick={() => choose(event.uri)}
						>
							{#snippet leading()}<span
									aria-hidden="true"
									class="bg-base-100 dark:bg-base-800 grid size-11 shrink-0 place-content-center rounded-lg text-center leading-none"
								>
									<span
										class="text-accent-600 dark:text-accent-400 text-[.625rem] font-semibold uppercase"
									>
										{when.toLocaleString(undefined, { month: 'short' })}
									</span><span class="text-base font-semibold">{when.getDate()}</span>
								</span>{/snippet}
						</ActionRow>
					{:else}<p role="status" class="px-2 text-sm">No events found.</p>{/each}
				{/if}
			</div>
		{/if}
	{/if}
{/if}
