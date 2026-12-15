<script lang="ts" module>
	import type { PlyrItem, PlyrPlayer } from '@atmo-dev/kit/plyr';
	type Kit = typeof import('@atmo-dev/kit/plyr');
	interface Session {
		player: PlyrPlayer;
		users: number;
		items: Map<string, PlyrItem>;
	}
	const sessions = new WeakMap<object, Session>();
</script>

<script lang="ts">
	import type { CardViewProps } from '@atmo-dev/kit/page';
	import { getPageHost, type CardData } from '../../context.ts';
	import { safeEmbedSrc } from '../../embeds.ts';
	import { onMount } from 'svelte';
	let { data, editing }: CardViewProps<CardData> = $props();
	const host = getPageHost();
	const settings = $derived(data?.settings ?? {});
	const src = $derived(safeEmbedSrc(settings.href, { hosts: ['plyr.fm'], pathPrefix: '/embed/' }));
	let kit = $state.raw<Kit>();
	let session = $state.raw<Session>();
	let item = $state.raw<PlyrItem>();
	let choice = $state<'official' | 'native'>();
	let failed = $state(false);
	onMount(() => {
		let disposed = false;
		void import('@atmo-dev/kit/plyr')
			.then((module) => {
				if (disposed || !module.PlyrCard) return;
				kit = module;
				session = sessions.get(host) ?? {
					player: new module.PlyrPlayer({ publicPlayback: true }),
					users: 0,
					items: new Map()
				};
				sessions.set(host, session);
				session.users++;
			})
			.catch(() => {});
		return () => {
			disposed = true;
			if (session && !--session.users) {
				session.player.destroy();
				sessions.delete(host);
			}
		};
	});
	$effect(() => {
		void src;
		choice = undefined;
		item = undefined;
		failed = false;
	});
	$effect(() => {
		const url = src,
			shared = session,
			api = kit;
		if (!shared || !api || !url || editing || choice !== 'native') return;
		const controller = new AbortController();
		void (async () => {
			try {
				const result = shared.items.get(url) ?? (await api.readPlyr(url, controller.signal));
				if (controller.signal.aborted) return;
				if (!result.tracks.length) throw new Error('No available tracks');
				if (!shared.items.has(url)) shared.items.set(url, result);
				item = shared.items.get(url);
			} catch {
				if (!controller.signal.aborted) failed = true;
			}
		})();
		return () => controller.abort();
	});
</script>

{#if !src}<div class="grid h-full place-items-center text-sm opacity-70">Missing plyr.fm URL</div>
{:else if choice === 'official' && !editing}
	<iframe
		class="size-full"
		{src}
		allow="autoplay; encrypted-media"
		loading="lazy"
		title="plyr.fm"
		referrerpolicy="no-referrer"
	></iframe>
{:else if kit && item && session && !editing}
	<kit.PlyrCard
		player={session.player}
		{item}
		artworkConsent
		variant={settings.look === 'vinyl'
			? 'vinyl'
			: settings.look === 'artwork'
				? 'artwork'
				: 'compact'}
	/>
{:else}
	<div class="flex h-full flex-col items-center justify-center gap-2 p-2 text-center text-sm">
		{#if failed}<span>Native player unavailable</span>
		{:else if kit}<button
				class="rounded-full bg-current/10 px-3 py-2 font-semibold"
				disabled={editing || !!choice}
				onclick={() => (choice = 'native')}
			>
				{choice ? 'Loading…' : 'Load plyr.fm'}
			</button>{/if}
		<button class="px-2 py-1" disabled={editing} onclick={() => (choice = 'official')}>
			Use plyr.fm embed
		</button>
	</div>
{/if}
