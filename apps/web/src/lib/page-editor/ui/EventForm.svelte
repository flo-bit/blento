<script lang="ts">
	import { Button, Input } from '@atmo-dev/kit';
	import { datetimeLocalToISO, isoToDatetimeLocalInTz } from '@atmo-dev/kit/events-data';
	import { onMount, untrack } from 'svelte';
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
		save,
		cancel
	}: {
		initial?: PageEvent;
		source?: string;
		hasCover?: boolean;
		save: (settings: Record<string, unknown>) => void;
		cancel: () => void;
	} = $props();
	const id = $props.id();
	// WebKit already includes UTC, while other engines may omit it.
	const zones = new Set(['UTC', ...Intl.supportedValuesOf('timeZone')]);
	function fields(event?: PageEvent) {
		const timezone = event?.timezone || Intl.DateTimeFormat().resolvedOptions().timeZone;
		return {
			name: event?.name || '',
			timezone,
			start: event ? isoToDatetimeLocalInTz(event.startsAt, timezone) : '',
			end: event?.endsAt ? isoToDatetimeLocalInTz(event.endsAt, timezone) : '',
			location: event?.location || '',
			tickets: event?.tickets || ''
		};
	}
	let draft = $state(untrack(() => fields(initial)));
	let link = $state(untrack(() => initial?.source ?? source));
	let suggestion = $state<ReturnType<typeof fields>>();
	let error = $state('');
	let loading = $state(false);
	let coverChange = $state.raw<File | null>();
	let preview = $state('');
	$effect(() => {
		if (!coverChange) {
			preview = '';
			return;
		}
		const url = URL.createObjectURL(coverChange);
		preview = url;
		return () => URL.revokeObjectURL(url);
	});
	const controller = new AbortController();
	onMount(() => {
		if (source && !initial) void refresh(true);
		return () => controller.abort();
	});
	async function refresh(first = false) {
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
				error = 'Private events can’t be imported.';
				return;
			}
			const result = response.ok && pageEvent(await response.json());
			if (!result) throw new Error();
			if (first) draft = fields(result);
			else suggestion = fields(result);
		} catch {
			error = 'Couldn’t read this event. Enter the details below.';
		} finally {
			loading = false;
		}
	}
	function submit() {
		if (loading) return;
		const timezone = zone(draft.timezone);
		if (!timezone) {
			error = 'Choose a valid time zone.';
			return;
		}
		if (
			(link.trim() && !externalEventLink(link)) ||
			(draft.tickets.trim() && !publicLink(draft.tickets))
		) {
			error = 'Use public HTTPS links without invite codes or parameters.';
			return;
		}
		function when(local: string, previous?: string) {
			if (previous && isoToDatetimeLocalInTz(previous, timezone!) === local) return previous;
			const iso = datetimeLocalToISO(local, timezone!);
			if (isoToDatetimeLocalInTz(iso, timezone!) !== local) throw new Error();
			return iso;
		}
		try {
			const event = pageEvent({
				name: draft.name,
				timezone,
				startsAt: when(draft.start, initial?.startsAt),
				endsAt: draft.end ? when(draft.end, initial?.endsAt) : undefined,
				location: draft.location.trim(),
				source: link.trim(),
				tickets: draft.tickets.trim()
			});
			if (!event) {
				error = 'Enter a name and a start before the end.';
				return;
			}
			save({ event, coverChange });
		} catch {
			error = 'Check the dates and time zone.';
		}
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
				bind:value={link}
				oninput={() => {
					suggestion = undefined;
					error = '';
				}}
			/>
		</label>
		{#if loading}<p role="status">Reading event…</p>{:else if externalEventLink(link)}<Button
				type="button"
				size="sm"
				variant="secondary"
				onclick={() => refresh()}
			>
				Refresh from link
			</Button>{/if}
		{#if suggestion}
			<p role="status">Choose which details to update.</p>
			{#each ['name', 'location', 'tickets'] as key (key)}
				{@const field = key as 'name' | 'location' | 'tickets'}
				{#if suggestion[field] && suggestion[field] !== draft[field]}<Button
						type="button"
						variant="secondary"
						class="h-auto wrap-anywhere whitespace-normal"
						onclick={() => {
							if (suggestion) draft[field] = suggestion[field];
						}}
					>
						Use {suggestion[field]}
					</Button>{/if}
			{/each}
			<Button
				type="button"
				variant="secondary"
				class="h-auto whitespace-normal"
				onclick={() => {
					if (suggestion) {
						draft.start = suggestion.start;
						draft.end = suggestion.end;
						draft.timezone = suggestion.timezone;
					}
				}}
			>
				Use {suggestion.start.replace('T', ' ')}
				{suggestion.end && `to ${suggestion.end.replace('T', ' ')}`} ({suggestion.timezone})
			</Button>
			<Button type="button" variant="ghost" onclick={() => (suggestion = undefined)}>
				Done reviewing
			</Button>
		{/if}
		{#if error}<p role="alert">{error}</p>{/if}
		<label class="grid min-w-0 gap-1">
			Event name<Input required maxlength={250} bind:value={draft.name} />
		</label>
		<label class="grid min-w-0 gap-1">
			Starts<Input required type="datetime-local" bind:value={draft.start} />
		</label>
		<label class="grid min-w-0 gap-1">
			Ends<Input type="datetime-local" bind:value={draft.end} />
		</label>
		<label class="grid min-w-0 gap-1">
			Time zone<Input required list={id} bind:value={draft.timezone} />
		</label>
		<datalist {id}>
			{#each zones as tz (tz)}<option value={tz}></option>{/each}
		</datalist>
		<label class="grid min-w-0 gap-1">
			Location<Input maxlength={300} bind:value={draft.location} />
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
		{#if preview}<img src={preview} alt="Event cover" class="max-h-32 max-w-full rounded-lg" />{/if}
		{#if coverChange || (hasCover && coverChange !== null)}<Button
				type="button"
				variant="ghost"
				onclick={() => (coverChange = null)}
			>
				Remove cover
			</Button>{/if}
	</fieldset>
	<div class="flex justify-end gap-2">
		<Button type="button" variant="ghost" onclick={cancel}>Cancel</Button><Button
			type="submit"
			disabled={loading}
		>
			{initial ? 'Save changes' : 'Add event'}
		</Button>
	</div>
</form>
