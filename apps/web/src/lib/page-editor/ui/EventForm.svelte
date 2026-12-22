<script lang="ts">
	import { Button, Input } from '@atmo-dev/kit';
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
	const id = $props.id();
	// WebKit already includes UTC, while other engines may omit it.
	const zones = new Set(['UTC', ...Intl.supportedValuesOf('timeZone')]);
	// New cards require a successful import. Saved cards can have no source.
	let dates = $state.raw(untrack(() => initial));
	const draft = $state(untrack(() => eventFields(initial)));
	let link = $state(untrack(() => initial?.source ?? source));
	let suggestion = $state.raw<PageEvent>();
	const proposed = $derived(suggestion && eventFields(suggestion));
	let error = $state('');
	let loading = $state(false);
	let coverChange = $state.raw<File | null>();
	let preview = $state('');
	$effect(() => {
		if (!coverChange) {
			preview = coverChange === null ? '' : (existingPreview ?? '');
			return;
		}
		const url = URL.createObjectURL(coverChange);
		preview = url;
		return () => URL.revokeObjectURL(url);
	});
	const controller = new AbortController();
	onMount(() => {
		if (source && !initial) void refresh();
		return () => controller.abort();
	});
	async function refresh() {
		const url = externalEventLink(link);
		if (!url || loading) return;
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
				if (!initial) dates = undefined;
				error = 'Private events can’t be imported.';
				return;
			}
			const result = response.ok && pageEvent(await response.json());
			if (!result) throw new Error();
			if (!dates) {
				dates = result;
				Object.assign(draft, eventFields(result));
			} else suggestion = result;
		} catch {
			error = 'Couldn’t read this event.';
		} finally {
			loading = false;
		}
	}
	function submit() {
		if (loading || !dates) return;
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
				startsAt: eventInstant(details.startsAt, timezone, dates.startsAt),
				endsAt: details.endsAt ? eventInstant(details.endsAt, timezone, dates.endsAt) : undefined,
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
		save({ event, coverChange });
	}
</script>

<form
	class="grid min-w-0 gap-3 text-sm"
	onsubmit={(e) => {
		e.preventDefault();
		submit();
	}}
>
	<fieldset disabled={loading} class="grid min-w-0 gap-3">
		<label class="grid min-w-0 gap-1">
			Public event link<Input
				type="url"
				placeholder="https://"
				readonly={!initial}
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
		{#if dates}
			<label class="grid min-w-0 gap-1">
				Event name<Input required maxlength={250} bind:value={draft.name} />
			</label>
			<label class="grid min-w-0 gap-1">
				Starts<Input required type="datetime-local" bind:value={draft.startsAt} />
			</label>
			<label class="grid min-w-0 gap-1">
				Ends<Input type="datetime-local" bind:value={draft.endsAt} />
			</label>
			<label class="grid min-w-0 gap-1">
				Time zone<Input required list={id} bind:value={draft.timezone} />
			</label>
			<datalist {id}>
				{#each zones as tz (tz)}<option value={tz}></option>{/each}
			</datalist>
			<label class="grid min-w-0 gap-1">
				Location<Input maxlength={300} bind:value={draft.venue} />
			</label>
			<label class="grid min-w-0 gap-1">
				Ticket link<Input type="url" placeholder="https://" bind:value={draft.tickets} />
			</label>
			<label class="grid min-w-0 gap-1">
				Cover<input
					class="w-full min-w-0 cursor-pointer text-sm file:mr-2 file:rounded-lg file:border file:px-2 file:py-1"
					type="file"
					accept="image/jpeg,image/png,image/webp,image/gif,image/avif"
					onchange={(e) => {
						const file = e.currentTarget.files?.[0];
						e.currentTarget.value = '';
						if (!file) return;
						if (
							!/^image\/(jpeg|png|webp|gif|avif)$/.test(file.type) ||
							!file.size ||
							file.size > 10000000
						) {
							error = 'Choose a raster image under 10 MB.';
							return;
						}
						error = '';
						coverChange = file;
					}}
				/>
			</label>
			{#if preview}<img
					src={preview}
					alt="Event cover"
					class="max-h-32 max-w-full rounded-lg"
				/>{/if}
			{#if coverChange || (hasCover && coverChange !== null)}<Button
					type="button"
					variant="ghost"
					onclick={() => (coverChange = null)}
				>
					Remove cover
				</Button>{/if}
		{/if}
	</fieldset>
	{#if error}<p role="alert">{error}</p>{/if}
	<div class="flex justify-end gap-2">
		<Button type="button" variant="ghost" onclick={cancel}>Cancel</Button><Button
			type="submit"
			disabled={loading || !dates}
		>
			{initial ? 'Save changes' : 'Add event'}
		</Button>
	</div>
</form>
