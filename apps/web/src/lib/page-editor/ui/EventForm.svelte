<script lang="ts">
	import { Button, Input } from '@atmo-dev/kit';
	import { EventCoverField, EventFields, type EventCover } from '@atmo-dev/kit/events';
	import { eventCoverFile } from '@atmo-dev/kit/events/editor';
	import { onMount, untrack } from 'svelte';
	import { eventFields, eventInstant } from '../event-draft.ts';
	import {
		externalEventLink,
		pageEvent,
		publicLink,
		type PageEvent
	} from '../../page/cards/event/snapshot.ts';
	import { zone } from '../../page/cards/event/invite.ts';
	let {
		initial,
		source = '',
		hasCover = false,
		existingPreview,
		save,
		cancel
	}: {
		initial?: PageEvent;
		source?: string;
		hasCover?: boolean;
		existingPreview?: string;
		save: (settings: Record<string, unknown>) => void;
		cancel: () => void;
	} = $props();
	const seed = $props.id();
	const draft = $state(untrack(() => eventFields(initial)));
	let dates = untrack(() => initial);
	let edited = false;
	// A picker can hold a partial time before it has a date to emit. Opening
	// one while the import is pending must also stop automatic replacement.
	function markEdited() {
		edited = true;
	}
	let link = $state(untrack(() => initial?.source ?? source));
	let suggestion = $state.raw<PageEvent>();
	const proposed = $derived(suggestion && eventFields(suggestion));
	let error = $state('');
	let loading = $state(false);
	let saving = $state(false);
	let accent = $state('');
	let cover = $state.raw<EventCover>(untrack(() => ({ kind: hasCover ? 'existing' : 'none' })));
	const controller = new AbortController();
	onMount(() => {
		if (source && !initial) void refresh(true);
		return () => controller.abort();
	});
	async function refresh(first = false) {
		const url = externalEventLink(link);
		if (!url || loading || saving) return;
		error = '';
		suggestion = undefined;
		loading = true;
		try {
			const response = await fetch(`/api/event-import?url=${encodeURIComponent(url)}`, {
				headers: { 'x-atmo-discovery': 'events' },
				signal: AbortSignal.any([controller.signal, AbortSignal.timeout(10000)])
			});
			if (response.status === 403) {
				link = '';
				error = 'Private events can’t be imported.';
				return;
			}
			const result = response.ok && pageEvent(await response.json());
			if (!result) throw new Error();
			// Even the first import becomes opt-in if the guest started typing.
			if (first && !edited) {
				dates = result;
				Object.assign(draft, eventFields(result));
			} else suggestion = result;
		} catch {
			error = 'Couldn’t read this event. Enter the details below.';
		} finally {
			loading = false;
		}
	}
	function acceptCover(next: EventCover) {
		if (next.kind === 'file') {
			const { type, size } = next.file;
			if (!/^image\/(jpeg|png|webp|gif|avif)$/.test(type) || !size || size > 10000000) {
				error = 'Choose a raster image up to 10 MB.';
				return;
			}
		}
		error = '';
		cover = next;
	}
	async function submit() {
		if (loading || saving) return;
		const details = $state.snapshot(draft);
		const timezone = zone(details.timezone);
		if (!timezone) {
			error = 'Choose a valid time zone.';
			return;
		}
		if (!details.name.trim() || details.name.trim().length > 250) {
			error = 'Enter an event name of up to 250 characters.';
			return;
		}
		if (
			(link.trim() && !externalEventLink(link)) ||
			(details.tickets.trim() && !publicLink(details.tickets))
		) {
			error = 'Use public HTTPS links without invite codes or parameters.';
			return;
		}
		let event: PageEvent | undefined;
		try {
			event = pageEvent({
				name: details.name,
				timezone,
				startsAt: eventInstant(details.startsAt, timezone, dates?.startsAt),
				endsAt: details.endsAt ? eventInstant(details.endsAt, timezone, dates?.endsAt) : undefined,
				location: details.venue.trim(),
				source: link.trim(),
				tickets: details.tickets.trim()
			});
		} catch {
			error = 'Check the dates and time zone.';
			return;
		}
		if (!event) {
			error = 'Enter a start before the end.';
			return;
		}
		error = '';
		saving = true;
		let coverChange;
		try {
			coverChange = await eventCoverFile({ ...details, seed, cover, accent });
		} catch {
			error = 'Couldn’t create the cover. Try another image.';
			return;
		} finally {
			saving = false;
		}
		if (!controller.signal.aborted) save({ event, coverChange });
	}
</script>

<form
	class="grid min-w-0 gap-3 text-sm"
	onsubmit={(e) => {
		e.preventDefault();
		void submit();
	}}
>
	<fieldset
		inert={saving}
		onpointerdowncapture={markEdited}
		onkeydowncapture={markEdited}
		class="grid min-w-0 gap-3"
	>
		<label class="grid min-w-0 gap-1">
			Public event link<Input
				type="url"
				placeholder="https://"
				disabled={loading}
				bind:value={link}
				oninput={() => {
					suggestion = undefined;
					error = '';
				}}
			/>
		</label>
		{#if loading}<p role="status">Reading event…</p>{:else if proposed}
			<p role="status">Choose which details to update.</p>
			{#each ['name', 'venue', 'tickets'] as key (key)}
				{@const field = key as 'name' | 'venue' | 'tickets'}
				{#if proposed[field] && proposed[field] !== draft[field]}<Button
						type="button"
						variant="secondary"
						class="h-auto wrap-anywhere whitespace-normal"
						onclick={() => {
							if (proposed) draft[field] = proposed[field];
						}}
					>
						Use {proposed[field]}
					</Button>{/if}
			{/each}
			<Button
				type="button"
				variant="secondary"
				class="h-auto whitespace-normal"
				onclick={() => {
					if (!proposed) return;
					dates = suggestion;
					draft.startsAt = proposed.startsAt;
					draft.endsAt = proposed.endsAt;
					draft.timezone = proposed.timezone;
				}}
			>
				Use {proposed.startsAt.replace('T', ' ')}
				{proposed.endsAt && `to ${proposed.endsAt.replace('T', ' ')}`} ({proposed.timezone})
			</Button>
			<Button type="button" variant="ghost" onclick={() => (suggestion = undefined)}>
				Done reviewing
			</Button>
		{:else if externalEventLink(link)}
			<Button type="button" size="sm" variant="secondary" onclick={() => refresh()}>
				Refresh from link
			</Button>
		{/if}
		<EventFields
			compact
			values={draft}
			onchange={(patch) => {
				markEdited();
				Object.assign(draft, patch);
			}}
		/>
		<EventCoverField
			compact
			{seed}
			{cover}
			{existingPreview}
			{accent}
			name={draft.name}
			startsAt={draft.startsAt}
			onchange={acceptCover}
			onaccent={(next) => (accent = next)}
		/>
	</fieldset>
	{#if error}<p role="alert">{error}</p>{/if}
	<div class="flex justify-end gap-2">
		<Button type="button" variant="ghost" onclick={cancel}>Cancel</Button><Button
			type="submit"
			disabled={loading || saving}
		>
			{initial ? 'Save changes' : 'Add event'}
		</Button>
	</div>
</form>
