<script lang="ts">
	import {
		ActorSearchField,
		Avatar,
		Button,
		createActorSearch,
		type ActorSummary
	} from '@atmo-dev/kit';
	import { onMount, tick } from 'svelte';
	import { Client, simpleFetchHandler } from '@atcute/client';
	import { isDid, isHandle } from '@atcute/lexicons/syntax';
	import { BSKY_API_URL } from '#lib/atproto/settings.ts';

	let {
		did,
		owner,
		onchoose,
		onsearch,
		onpost,
		profile,
		ownerDid
	}: {
		did?: string;
		owner?: string;
		/** The owner's DID, to show their name and picture instead of `owner`. */
		ownerDid?: string;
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
	let field = $state<HTMLDivElement>();
	let accountRow = $state<HTMLDivElement>();
	$effect(() => onsearch?.(changing || !!query));
	async function change() {
		changing = true;
		await tick();
		field?.querySelector('input')?.focus();
	}
	async function cancel() {
		request++;
		loading = false;
		postKey = undefined;
		query = error = '';
		changing = false;
		await tick();
		accountRow?.querySelector('button')?.focus();
	}
	function address(value: string) {
		request++;
		loading = false;
		postKey =
			/^https?:\/\/bsky\.app\/profile\/[^/?#]+\/post\/([a-z0-9._:~-]+)\/?(?:[?#].*)?$/i.exec(
				value.trim()
			)?.[1];
		return handle(value);
	}
	let alive = true;
	onMount(() => {
		if (profile && did === '') {
			query = address(profile);
			void exact();
		}
		// A lookup still running when this field goes (Back, another source) never reports back.
		return () => {
			alive = false;
			request++;
		};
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
	const shown = $derived(did || (did === undefined ? ownerDid : undefined));
	$effect(() => {
		const target = shown;
		if (!target || actor?.did === target) return;
		let active = true;
		void lookup(target).then((result) => {
			if (active && alive && result) actor = result;
		});
		return () => {
			active = false;
		};
	});
	function choose(result?: ActorSummary) {
		if (!alive) return;
		request++;
		loading = false;
		onpost?.(result ? postKey : undefined);
		postKey = undefined;
		actor = result;
		changing = false;
		query = '';
		error = '';
		onchoose(result?.did);
		void tick().then(() => accountRow?.querySelector('button')?.focus({ preventScroll: true }));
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
		if (!alive || request !== key || query !== requested) return;
		loading = false;
		if (result) choose(result);
		else error = 'Account not found. Check the handle or profile link.';
	}
</script>

{#if changing || (!owner && !did) || did === ''}
	<div class="flex min-w-0 items-center gap-1" data-account-pending={query ? '' : undefined}>
		<div
			bind:this={field}
			class="min-w-0 flex-1 max-md:[&_input]:text-base"
			{@attach submitAccount}
		>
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
				class="min-h-11"
				aria-busy={loading}
				disabled={loading}
				onclick={exact}
			>
				{loading ? 'Finding…' : 'Use'}
			</Button>{/if}
	</div>
	{#if changing}<Button
			type="button"
			size="sm"
			variant="ghost"
			class="min-h-10 justify-self-start"
			onclick={cancel}
		>
			Cancel
		</Button>{/if}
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
	{@const profile = shown && actor?.did === shown ? actor : undefined}
	{@const name = profile?.handle ?? (did ? 'Selected account' : (owner ?? 'My account'))}
	<div bind:this={accountRow} class="flex min-w-0 items-center gap-3" data-account={profile?.did}>
		<Avatar name={profile?.displayName || name} src={profile?.avatar} size={36} />
		<span class="grid min-w-0 flex-1">
			{#if profile}<span class="truncate text-sm font-medium">
					{profile.displayName || profile.handle}
				</span><span class="text-base-500 truncate text-xs">@{profile.handle}</span>
			{:else}<span class="truncate text-sm font-medium">
					{!did && owner && owner !== 'My account' ? '@' : ''}{name}
				</span>{/if}
		</span>
		<Button type="button" size="sm" variant="ghost" class="min-h-11" onclick={change}>
			Change
		</Button>
	</div>
{/if}
