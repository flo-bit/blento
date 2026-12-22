<script lang="ts">
	import type { CardViewProps } from '@atmo-dev/kit/page';
	import { getPageHost, type CardData } from '../../context.ts';
	import LiveStatus from '../LiveStatus.svelte';
	import { nodeFor, useLive } from '../live.svelte.ts';
	import * as loads from '../loads.ts';
	import { useNow } from './clock.svelte.ts';
	import FeedExample from '../articles/FeedExample.svelte';
	import EventClassic from './EventClassic.svelte';
	import Invite from './Invite.svelte';
	import { safeSrc } from '../../safe.ts';
	import { pageEvent } from './snapshot.ts';
	import { parseEventUri, toInvite, type Invite as Invitation } from './invite.ts';

	// `data.loaded`: the event record `load` read; in the browser only when the render had none.
	// Classic is the card as it was; the other looks are invitations.
	let props: CardViewProps<CardData> = $props();
	const data = $derived(props.data);
	const host = getPageHost();
	const settings = $derived(data?.settings ?? {});
	const classic = $derived(settings.look === 'classic');
	const live = useLive(
		host,
		(sources) => loads.event(nodeFor('event', settings, host.did), sources),
		() => !!data?.loaded || !settings.uri || settings.look === 'classic'
	);
	const where = $derived(parseEventUri(settings.uri));
	const snapshot = $derived.by((): Invitation | undefined => {
		const event = pageEvent(settings.event);
		if (!event) return;
		const art = settings.cover
			? host.blobUrl(host.did, settings.cover, { format: 'jpeg' })
			: settings.pendingCover;
		return {
			...event,
			key: 'page',
			venue: event.location,
			href: event.tickets || event.source || '',
			art: safeSrc(art),
			cancelled: false,
			online: false
		};
	});
	const invite = $derived(
		snapshot ??
			(where
				? toInvite(data?.loaded ?? live.value, where.repo, where.rkey, (did, blob) =>
						host.blobUrl(did, blob, { format: 'jpeg' })
					)
				: undefined)
	);
	const now = useNow(() => !props.editing && !!(settings.uri || snapshot) && !classic);
</script>

{#if props.editing && !settings.uri && !snapshot}
	<FeedExample kind="events" look={settings.look} hint="Add an event URL" />
{:else if classic}
	<EventClassic {...props} {snapshot} />
{:else if invite}
	<div class={['h-full', settings.label && 'pt-8']}>
		<Invite {invite} look={settings.look} now={now.value} />
	</div>
{:else}
	<LiveStatus pending={live.pending} loading="Loading event…" unavailable="Event unavailable" />
{/if}
