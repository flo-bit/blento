<script lang="ts">
	import {
		ActorSearchField,
		Avatar,
		Button,
		createActorSearch,
		type ActorSummary
	} from '@atmo-dev/kit';
	import { onMount } from 'svelte';
	import { Client, simpleFetchHandler } from '@atcute/client';
	import { isDid, isHandle } from '@atcute/lexicons/syntax';
	import { BSKY_API_URL } from '#lib/atproto/settings.ts';

	let {
		did,
		owner,
		onchoose,
		onsearch,
		onpost,
		profile
	}: {
		did?: string;
		owner?: string;
		profile?: string;
		onchoose: (did?: string) => void;
		onsearch?: (searching: boolean) => void;
		onpost?: (rkey?: string) => void;
	} = $props();
	const search = createActorSearch({ host: BSKY_API_URL });
	const client = new Client({ handler: simpleFetchHandler({ service: BSKY_API_URL }) });
	let query = $state('');
	let changing = $state(false);
	let actor = $state.raw<ActorSummary>();
	let error = $state('');
	let loading = $state(false);
	let postKey: string | undefined;
	let request = 0;
	$effect(() => onsearch?.(changing));
	function address(value: string) {
		request++;
		loading = false;
		postKey =
			/^https?:\/\/bsky\.app\/profile\/[^/?#]+\/post\/([a-z0-9._:~-]+)\/?(?:[?#].*)?$/i.exec(
				value.trim()
			)?.[1];
		return handle(value);
	}
	onMount(() => {
		if (profile && did === '') {
			query = address(profile);
			void exact();
		}
	});
	function handle(value: string) {
		return value
			.trim()
			.replace(/^https?:\/\/bsky\.app\/profile\/([^/?#]+).*$/i, '$1')
			.replace(/^@/, '');
	}
	async function lookup(value: string) {
		const name = handle(value);
		if (!isDid(name) && !isHandle(name)) return;
		const res = await client
			.get('app.bsky.actor.getProfile', { params: { actor: name } })
			.catch(() => undefined);
		if (res?.ok && isDid(res.data.did) && (!isDid(name) || name === res.data.did)) return res.data;
	}
	$effect(() => {
		if (!did || actor?.did === did) return;
		let active = true;
		void lookup(did).then((result) => {
			if (active && result) actor = result;
		});
		return () => {
			active = false;
		};
	});
	function choose(result?: ActorSummary) {
		request++;
		loading = false;
		onpost?.(result ? postKey : undefined);
		postKey = undefined;
		actor = result;
		changing = false;
		query = '';
		error = '';
		onchoose(result?.did);
	}
	// Kit submits the enclosing form on Enter. Resolve this field first, unless
	// the combobox is handling a highlighted suggestion or an IME composition.
	function submitAccount(node: HTMLElement) {
		function key(event: KeyboardEvent) {
			if (
				event.key !== 'Enter' ||
				event.isComposing ||
				!(event.target instanceof HTMLInputElement) ||
				event.target.getAttribute('aria-activedescendant') ||
				!query
			)
				return;
			event.preventDefault();
			event.stopPropagation();
			if (!loading) void exact();
		}
		node.addEventListener('keydown', key, true);
		return () => node.removeEventListener('keydown', key, true);
	}
	async function exact() {
		const key = ++request;
		const requested = query;
		loading = true;
		const result = await lookup(requested);
		if (request !== key || query !== requested) return;
		loading = false;
		if (result) choose(result);
		else error = 'Account not found. Check the handle or profile link.';
	}
</script>

{#if changing || (!owner && !did) || did === ''}
	<div class="flex min-w-0 items-center gap-1" data-account-pending={query ? '' : undefined}>
		<div class="min-w-0 flex-1" {@attach submitAccount}>
			<ActorSearchField
				label="Find an account"
				placeholder={onpost ? 'Handle, profile or post link' : 'Handle or Bluesky profile link'}
				bind:value={
					() => query,
					(value) => {
						query = address(value);
						error = '';
					}
				}
				searchActors={(value, signal) =>
					/[/:]/.test(value) ? Promise.resolve([]) : search(value, signal)}
				onSelect={choose}
			/>
		</div>
		{#if query}<Button
				type="button"
				size="sm"
				variant="secondary"
				disabled={loading}
				onclick={exact}
			>
				Use
			</Button>
		{:else if did || (owner && did === undefined)}<Button
				type="button"
				size="sm"
				variant="ghost"
				onclick={() => (changing = false)}
			>
				Back
			</Button>{/if}
	</div>
	{#if owner && did !== undefined}<Button
			type="button"
			size="sm"
			variant="ghost"
			onclick={() => choose()}
		>
			Use my account
		</Button>{/if}
	{#if error}<p role="alert" class="text-sm">{error}</p>{/if}
{:else}
	{@const profile = actor?.did === did ? actor : undefined}
	{@const name = profile?.handle ?? (did ? 'Selected account' : (owner ?? 'My account'))}
	<div class="flex min-w-0 items-center gap-2">
		<Avatar {name} src={profile?.avatar} size={32} />
		<span class="min-w-0 flex-1 truncate text-sm font-medium">
			{profile || (!did && owner && owner !== 'My account') ? '@' : ''}{name}
		</span>
		<Button type="button" size="sm" variant="ghost" onclick={() => (changing = true)}>
			Change
		</Button>
	</div>
{/if}
