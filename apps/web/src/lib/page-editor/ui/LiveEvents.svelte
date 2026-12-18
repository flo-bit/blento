<script lang="ts">
	import { Button, IconButton, Icon, Input, Select } from '@atmo-dev/kit';
	import { Trash2 } from '@sketchyicons/svelte';
	import { eventUri } from '../../page/feed.ts';
	let {
		owner,
		pins = [],
		onchange,
		canAdd
	}: {
		owner?: string;
		pins?: string[];
		onchange: (pins: string[]) => void;
		canAdd: boolean;
	} = $props();
	function webLink(uri: string) {
		return uri.replace(
			/^at:\/\/([^/]+)\/community\.lexicon\.calendar\.event\/([^/]+)$/,
			'https://atmo.rsvp/p/$1/e/$2'
		);
	}
	let events = $state.raw<{ name: string; date: string; uri: string }[]>();
	$effect(() => {
		if (!owner) return;
		const controller = new AbortController();
		void import('../live.ts')
			.then((live) => live.events(owner!, controller.signal))
			.then((result) => {
				if (!controller.signal.aborted) events = result;
			})
			.catch(() => {
				events = [];
			});
		return () => controller.abort();
	});
</script>

<p class="text-sm">Pinned events stay first until removed.</p>
{#each pins as uri, j (j)}
	{@const match = events?.find((e) => e.uri === eventUri(uri))}
	<div class="flex min-w-0 items-center gap-1">
		{#if match}<span class="min-w-0 flex-1 truncate text-sm font-medium">{match.name}</span>
		{:else}
			<Input
				class="min-w-0"
				aria-label="Pinned event link {j + 1}"
				inputmode="url"
				autocomplete="off"
				autocapitalize="off"
				placeholder="Paste an atmo.rsvp event link"
				value={webLink(uri)}
				oninput={(e) => onchange(pins.with(j, e.currentTarget.value))}
			/>
		{/if}
		<IconButton
			type="button"
			label="Unpin event {j + 1}"
			class="size-10 shrink-0"
			onclick={() => onchange(pins.toSpliced(j, 1))}
		>
			<Icon img={Trash2} size={16} />
		</IconButton>
	</div>
{/each}
{#if canAdd}
	{#if events?.length}
		<Select
			aria-label="Pin an event"
			class="min-h-10 py-2 pr-8 pl-3 text-sm"
			value=""
			onchange={(e) => {
				const value = e.currentTarget.value;
				onchange([...pins, value === 'other' ? '' : value]);
				e.currentTarget.value = '';
			}}
		>
			<option value="" disabled>Pin an event</option>
			{#each events as event (event.uri)}<option
					value={event.uri}
					disabled={pins.includes(event.uri)}
				>
					{event.name} · {event.date.slice(0, 10)}
				</option>{/each}
			<option value="other">Paste event link…</option>
		</Select>
	{:else}<Button
			type="button"
			size="sm"
			variant="secondary"
			onclick={() => onchange([...pins, ''])}
		>
			Pin an event
		</Button>{/if}
{/if}
