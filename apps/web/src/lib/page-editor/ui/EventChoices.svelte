<script lang="ts">
	import { Button, Input } from '@atmo-dev/kit';
	import { isCanonicalResourceUri } from '@atcute/lexicons/syntax';
	import { untrack } from 'svelte';
	import { eventUri } from '../../page/feed.ts';
	import { allowedCard, type IntegrationTarget, type IntegrationChoice } from '../integrations.ts';
	import LiveAccount from './LiveAccount.svelte';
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
	let input = $state(untrack(() => initial));
	let error = $state('');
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
		const uri = eventUri(value);
		if (
			!isCanonicalResourceUri(uri) ||
			!/^at:\/\/[^/]+\/community\.lexicon\.calendar\.event\/[^/]+$/.test(uri) ||
			!entry
		) {
			error = 'Enter an atmo.rsvp event link.';
			return;
		}
		const [, , repo, , key] = uri.split('/');
		onchoose({
			kind: 'card',
			element: entry,
			settings: { uri, href: `https://atmo.rsvp/p/${repo}/e/${key}` }
		});
	}
</script>

{#if entry}<LiveAccount
		{did}
		owner={owner ? 'My account' : undefined}
		onchoose={(id) => (did = id)}
		onsearch={(value) => (searching = value)}
	/>{/if}
{#if actor && actor === owner && target.feeds}
	<div class="grid gap-1.5">
		<p class="text-base-500 text-xs">Updates automatically</p>
		<div class="flex flex-wrap gap-2">
			{#each [1, 5] as count (count)}<Button
					size="sm"
					variant="secondary"
					onclick={() =>
						onchoose({
							kind: 'feed',
							feed: { sources: [{ kind: 'events', count, soonest: true }], count }
						})}
				>
					{count === 1 ? 'Next event' : 'Upcoming events'}
				</Button>{/each}
		</div>
	</div>
{/if}
{#if entry}
	{#if actor}<h4 class="text-sm font-medium">Choose an event</h4>
		{#if failed}<p role="alert" class="text-sm">
				Couldn’t load events. <Button variant="ghost" size="sm" onclick={() => retry++}>
					Retry
				</Button>
			</p>
		{:else if !events}<p role="status" class="text-sm">Loading events…</p>
		{:else}<div class="grid max-h-64 min-w-0 gap-1 overflow-y-auto">
				{#each events as event (event.uri)}
					<button
						class="hover:bg-base-100 dark:hover:bg-base-800 grid min-w-0 cursor-pointer rounded-lg p-2 text-left text-sm"
						type="button"
						onclick={() => choose(event.uri)}
					>
						<span class="truncate font-medium">{event.name}</span><time
							class="text-base-500 text-xs"
							datetime={event.date}
						>
							{new Date(event.date).toLocaleString(undefined, {
								dateStyle: 'medium',
								timeStyle: 'short'
							})}
						</time>
					</button>
				{:else}<p role="status" class="text-sm">No events found.</p>{/each}
			</div>{/if}
	{/if}
	<form
		class="flex min-w-0 gap-2"
		onsubmit={(e) => {
			e.preventDefault();
			choose(input);
		}}
	>
		<Input
			aria-label="Event link"
			placeholder="Paste an atmo.rsvp event link"
			inputmode="url"
			bind:value={input}
			oninput={() => (error = '')}
		/>{#if input.trim()}<Button type="submit" size="sm">Add event</Button>{/if}
	</form>
	{#if error}<p role="alert" class="text-sm">{error}</p>{/if}
{/if}
