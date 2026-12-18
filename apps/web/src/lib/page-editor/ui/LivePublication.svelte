<script lang="ts">
	import { Select, Button } from '@atmo-dev/kit';
	import LiveAccount from './LiveAccount.svelte';
	import { untrack } from 'svelte';
	import { publicationLabels, type Publication } from '../publication-labels.ts';
	let {
		owner,
		ownerDid,
		value,
		onchange,
		index,
		available,
		taken
	}: {
		owner?: string;
		ownerDid?: string;
		value?: string;
		onchange: (uri?: string) => void;
		index: number;
		available?: Publication[];
		taken: (uri?: string) => boolean;
	} = $props();
	let account = $state(
		untrack(() => (value?.split('/')[2] === ownerDid ? undefined : value?.split('/')[2]))
	);
	let other = $state.raw<Publication[]>();
	let failed = $state(false);
	let retry = $state(0);
	const loaded = $derived(account ? other : available);
	const choices = $derived(loaded && publicationLabels(loaded));
	$effect(() => {
		const did = account;
		void retry;
		if (!did) return;
		other = undefined;
		failed = false;
		const controller = new AbortController();
		void import('../live.ts')
			.then((live) => live.publications(did, controller.signal))
			.then((result) => {
				if (controller.signal.aborted) return;
				other = result;
				if (!value && result.length === 1 && !taken(result[0].uri)) onchange(result[0].uri);
			})
			.catch(() => {
				if (!controller.signal.aborted) failed = true;
			});
		return () => controller.abort();
	});
</script>

<LiveAccount
	{owner}
	did={account}
	onchoose={(did) => {
		if (account === did) return;
		account = did;
		onchange(did ? '' : undefined);
	}}
/>
{#if account || owner || value}
	<Select
		aria-label="Publication {index + 1}"
		class="min-h-10 py-2 pr-8 pl-3 text-sm"
		wrapperClass="min-w-0"
		value={value ?? ''}
		onchange={(e) => onchange(e.currentTarget.value || undefined)}
	>
		{#if !account}<option value="" disabled={value !== undefined && taken()}>My articles</option>
		{:else}<option value="" disabled>
				{failed
					? 'Publications unavailable'
					: !choices
						? 'Loading publications…'
						: choices.length
							? 'Choose a publication'
							: 'No publications found'}
			</option>{/if}
		{#if value && !choices?.some((p) => p.uri === value)}<option {value}>
				Selected publication
			</option>{/if}
		{#each choices ?? [] as pub (pub.uri)}<option
				value={pub.uri}
				disabled={value !== pub.uri && taken(pub.uri)}
			>
				{pub.label}
			</option>{/each}
	</Select>
{/if}
{#if failed}<Button type="button" size="sm" variant="ghost" onclick={() => retry++}>
		Retry loading publications
	</Button>{/if}
