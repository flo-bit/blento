<script lang="ts" module>
	import type { PlyrItem, PlyrPlayer } from '@atmo-dev/kit/plyr';
	type Kit = typeof import('@atmo-dev/kit/plyr');
	interface Session {
		player: PlyrPlayer;
		users: number;
		items: Map<string, { item: PlyrItem; viewers: number }>;
	}
	const sessions = new WeakMap<object, Session>();
</script>

<script lang="ts">
	import type { CardViewProps } from '@atmo-dev/kit/page';
	import { getPageHost, type CardData } from '../../context.ts';
	import { safeEmbedSrc } from '../../embeds.ts';
	import MediaExample from '../music/MediaExample.svelte';
	import Album from './Album.svelte';
	import { playerTitle } from '../../share-content.ts';
	import { demos } from './starter.ts';
	import { onMount } from 'svelte';
	let { data, editing }: CardViewProps<CardData> = $props();
	const host = getPageHost();
	const settings = $derived(data?.settings ?? {});
	const src = $derived(safeEmbedSrc(settings.href, { hosts: ['plyr.fm'], pathPrefix: '/embed/' }));
	let kit = $state.raw<Kit>();
	let session = $state.raw<Session>();
	let item = $state.raw<PlyrItem>();
	// The native player cannot read this link (an older id, a list it does not support, or
	// plyr.fm is unreachable): plyr.fm's own player shows it instead.
	let failed = $state(false);
	// This is display copy only. Never synthesize tracks, artwork URLs or player state.
	const preview = $derived.by(() => {
		if (settings.look !== 'album' || !src || item) return;
		const kind = new URL(src).pathname.split('/')[2];
		if (kind !== 'album' && kind !== 'playlist') return;
		const title = playerTitle(settings.title) || playerTitle(data?.media?.title);
		if (!title && settings.href === demos.href) return { ...demos, failed };
		return {
			title: title || (kind === 'album' ? 'Album' : 'Playlist'),
			edition: 'plyr.fm',
			failed
		};
	});
	const slot = $derived(Symbol(src));
	let requested = $state<string>();
	function loadFrame() {
		session?.player.showEmbed(slot);
		requested = src;
	}

	onMount(() => {
		let disposed = false;
		void import('@atmo-dev/kit/plyr')
			.then((module) => {
				if (disposed) return;
				kit = module;
				session = sessions.get(host) ?? {
					player: new module.PlyrPlayer({ publicPlayback: true }),
					users: 0,
					items: new Map()
				};
				sessions.set(host, session);
				session.users++;
			})
			.catch(() => {
				if (!disposed) failed = true;
			});
		return () => {
			disposed = true;
			if (session && !--session.users) {
				session.player.destroy();
				sessions.delete(host);
			}
		};
	});
	// Reads the track or list as soon as the card is shown. Metadata only: nothing plays until
	// the visitor presses play.
	$effect(() => {
		const url = src,
			shared = session,
			api = kit;
		item = undefined;
		failed = false;
		requested = undefined;
		if (!shared || !api || !url) return;
		const controller = new AbortController();
		let viewed: { item: PlyrItem; viewers: number } | undefined;
		void (async () => {
			try {
				const result = shared.items.get(url)?.item ?? (await api.readPlyr(url, controller.signal));
				if (controller.signal.aborted) return;
				if (!result.tracks.length) throw new Error('No available tracks');
				viewed = shared.items.get(url) ?? { item: result, viewers: 0 };
				shared.items.set(url, viewed);
				viewed.viewers++;
				item = viewed.item;
			} catch {
				if (!controller.signal.aborted) failed = true;
			}
		})();
		return () => {
			controller.abort();
			// Changing the source or leaving Preview must not strand audio in a sibling card.
			if (viewed && !--viewed.viewers && shared.player.item === viewed.item)
				shared.player.destroy();
		};
	});
	// A track plyr.fm only streams in its own player: once play is pressed, that player (for the
	// whole list, so the queue stays) replaces the card, instead of Kit's extra "Load" button.
	// Like Kit's own fallback, it closes again when another card starts playing.
	const handoff = $derived(!!item && session?.player.item === item && session.player.providerOnly);
	const showFrame = $derived(
		!editing && (handoff || (session ? session.player.embed === slot : failed && requested === src))
	);
</script>

<!-- Kit's player draws its own rounded panel inside the card. Its radius is cleared so the card's
     clip, which follows the theme's card radius, is the only corner at any radius. The compact
     player sits on the card's own colour, so no second background shows at the curve. -->
<div
	class="plyr-card size-full"
	inert={editing}
	data-plyr={!src
		? 'missing'
		: showFrame
			? 'frame'
			: failed
				? 'fallback'
				: item
					? 'native'
					: 'loading'}
>
	{#if editing && !settings.href}
		<MediaExample message="Add a plyr.fm link" look={settings.look} />
	{:else if !src}
		<div class="grid h-full place-items-center text-sm">Invalid plyr.fm link</div>
	{:else if failed && editing}
		<div class="grid h-full place-items-center text-sm">plyr.fm preview unavailable</div>
	{:else if preview && !showFrame}
		<Album {preview} {loadFrame} />
	{:else if failed && !showFrame}
		<button
			type="button"
			class="size-full cursor-pointer text-sm font-medium focus-visible:outline-2 focus-visible:-outline-offset-4"
			onclick={loadFrame}
		>
			Load plyr.fm player
		</button>
	{:else if showFrame}
		<!-- No autoplay: plyr.fm's player starts only when its own play button is pressed. -->
		<iframe
			class="block size-full"
			{src}
			allow="encrypted-media"
			loading="lazy"
			title="plyr.fm player"
			referrerpolicy="no-referrer"
		></iframe>
	{:else if kit && item && session}
		{#if settings.look === 'album' && (item.kind === 'album' || item.kind === 'playlist')}
			<Album player={session.player} {item} {loadFrame} />
		{:else}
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
		{/if}
	{:else}
		<span class="grid h-full place-items-center text-sm" role="status">Loading plyr.fm…</span>
	{/if}
</div>

<style>
	.plyr-card {
		--atmo-radius-panel: 0px;
	}
	.plyr-card :global(.surface.compact) {
		background: transparent;
		color: inherit;
	}
</style>
