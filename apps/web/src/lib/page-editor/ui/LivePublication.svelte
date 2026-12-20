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
		prefillSingle = false,
		taken
	}: {
		owner?: string;
		ownerDid?: string;
		value?: string;
		onchange: (uri?: string) => void;
		index: number;
		available?: Publication[];
		/** Only prefill a draft with a separate Save step. Inline changes write immediately. */
		prefillSingle?: boolean;
		taken: (uri?: string) => boolean;
	} = $props();
	let account = $state(
		untrack(() => (value?.split('/')[2] === ownerDid ? undefined : value?.split('/')[2]))
	);
	let other = $state.raw<Publication[]>();
	let failed = $state(false);
	let retry = $state(0);
	// The inline editor keeps its saved value until a complete replacement is chosen.
	// Never display that old publication under a newly selected account.
	const selected = $derived(account && value?.split('/')[2] !== account ? '' : value);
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
				if (prefillSingle && !selected && result.length === 1 && !taken(result[0].uri))
					onchange(result[0].uri);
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
		class="min-h-11 py-2 pr-8 pl-3 text-sm max-md:text-base"
		wrapperClass="min-w-0"
		value={selected ?? ''}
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
		{#if selected && !choices?.some((p) => p.uri === selected)}<option value={selected}>
				Selected publication
			</option>{/if}
		{#each choices ?? [] as pub (pub.uri)}<option
				value={pub.uri}
				disabled={selected !== pub.uri && taken(pub.uri)}
			>
				{pub.label}
			</option>{/each}
	</Select>
{/if}
{#if failed}<Button type="button" size="sm" variant="ghost" onclick={() => retry++}>
		Retry loading publications
	</Button>{/if}
