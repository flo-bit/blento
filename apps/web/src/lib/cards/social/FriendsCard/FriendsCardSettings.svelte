<script lang="ts">
	import { onMount } from 'svelte';
	import type { SettingsComponentProps } from '../../types';
	import { ActorSearchField, Avatar, createActorSearch } from '@atmo-dev/kit';
	import { BSKY_API_URL } from '#lib/atproto/settings.ts';
	import { getBlentoOrBskyProfile } from '#lib/atproto/methods.ts';
	import type { Did } from '@atcute/lexicons';
	import type { FriendsProfile } from '.';
	import { SettingsSection } from '../../_settings';

	let { item = $bindable() }: SettingsComponentProps = $props();

	let dids = $derived((item.cardData.friends ?? []) as string[]);
	const lastFriend = $derived(item.id !== 'new' && dids.length === 1);

	let profiles = $state<Record<string, FriendsProfile | null>>({});

	async function fetchProfile(did: string) {
		if (did in profiles) return;
		try {
			const p = await getBlentoOrBskyProfile({ did: did as Did });
			profiles = { ...profiles, [did]: p ?? null };
		} catch {
			profiles = { ...profiles, [did]: null };
		}
	}

	onMount(() => {
		for (const did of dids) fetchProfile(did);
	});

	const searchActors = createActorSearch({ host: BSKY_API_URL });
	let query = $state('');

	function addFriend(actor: { did: string; handle: string }) {
		query = '';
		if (!item.cardData.friends) item.cardData.friends = [];
		if (dids.length >= 25 || dids.includes(actor.did)) return;
		item.cardData.friends = [...item.cardData.friends, actor.did];
		fetchProfile(actor.did);
	}

	function removeFriend(did: string) {
		item.cardData.friends = (item.cardData.friends ?? []).filter((d: string) => d !== did);
	}
</script>

<SettingsSection>
	{#if dids.length > 0}
		<div class="flex flex-col gap-1">
			{#each dids as did (did)}
				{@const profile = profiles[did]}
				<div
					class="bg-base-200/20 dark:bg-base-800/20 rounded-ui flex items-center gap-2 py-1 pr-1 pl-2"
				>
					<Avatar name={profile?.handle ?? did} src={profile?.avatar} size={28} />
					<span class="text-base-700 dark:text-base-200 flex-1 truncate text-sm">
						{profile === undefined ? 'Loading…' : (profile?.handle ?? did)}
					</span>
					{#if !lastFriend}
						<button
							type="button"
							class="text-base-400 dark:text-base-500 shrink-0 cursor-pointer rounded-md p-1 hover:text-rose-500"
							aria-label="Remove friend"
							onclick={() => removeFriend(did)}
						>
							<svg
								viewBox="0 0 24 24"
								fill="none"
								stroke="currentColor"
								stroke-width="2"
								class="size-4"
							>
								<path stroke-linecap="round" stroke-linejoin="round" d="M6 18 18 6M6 6l12 12" />
							</svg>
						</button>
					{/if}
				</div>
			{/each}
		</div>
	{:else}
		<p class="text-base-500 dark:text-base-400 text-xs">No friends added yet.</p>
	{/if}

	{#if dids.length < 25}
		<ActorSearchField
			bind:value={query}
			{searchActors}
			onSelect={addFriend}
			label="Add a friend"
			placeholder="Add a friend by handle"
		/>
	{:else}
		<p class="text-base-500 dark:text-base-400 text-xs">Up to 25 friends per card.</p>
	{/if}
</SettingsSection>
