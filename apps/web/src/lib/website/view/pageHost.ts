/** Blento's hooks for the staged card views (`#lib/page/context.ts`). */
import { goto } from '$app/navigation';
import { user } from '#lib/atproto/index.ts';
import { atProtoLoginModalState } from '#lib/atproto/LoginModal.svelte';
import {
	getAuthorFeed,
	getCDNImageBlobUrl,
	getHandleOrDid,
	getRecord,
	resolveHandle
} from '#lib/atproto/methods.ts';
import { sourceReader, DEFAULT_ALLOWED_ORIGINS, memoryCache } from '@atmo-dev/kit/page-sources';
import type { Did, Handle } from '@atcute/lexicons';
import { openImageViewer } from '#lib/components/image-viewer/imageViewer.svelte.ts';
import { qrOverlay } from '#lib/components/qr/qrOverlay.svelte.ts';
import { videoPlayer } from '#lib/components/YoutubeVideoPlayer.svelte';
import type { PageViewHost, QrAction } from '#lib/page/context.ts';
import { BlueskyPost } from '#lib/components/bluesky-post/index.ts';

export function blentoPageHost(
	did: string,
	additionalData: Record<string, unknown> = {},
	canEdit?: () => boolean,
	handle?: string
): PageViewHost {
	let live: ReturnType<typeof sourceReader> | undefined;
	return {
		did,
		handle,
		canEdit,
		loaded(cardType, key) {
			const entry = additionalData[cardType];
			return key === undefined ? entry : (entry as Record<string, unknown> | undefined)?.[key];
		},
		blobUrl: (owner, blob, opts) =>
			getCDNImageBlobUrl({ did: owner, blob, type: opts?.format === 'jpeg' ? 'jpeg' : 'webp' }),
		async tangled(url, mode, signal) {
			const { readCard } = await import('#lib/page/cards/tangled/adapter.ts');
			return readCard(url, mode, {
				fetch,
				signal,
				timeout: 6000,
				allowedOrigins: ['https://public.api.bsky.app', 'https://api.tangled.org'],
				now: () => new Date()
			});
		},
		async forMyClient(clientId, signal) {
			const response = await fetch(`/api/for-my-client?id=${encodeURIComponent(clientId)}`, {
				signal
			});
			if (!response.ok) return undefined;
			const { checkRelayed } = await import('#lib/page/cards/for-my/client.ts');
			return checkRelayed(await response.json(), clientId);
		},
		async stickerUrl(ref) {
			const { resolvePin } = await import('#lib/page-blocks/stickers/records.ts');
			return resolvePin(
				ref,
				(owner, collection, rkey) =>
					getRecord({ did: owner as Did, collection: collection as never, rkey }),
				(owner, cid) =>
					getCDNImageBlobUrl({ did: owner, blob: { $type: 'blob', ref: { $link: cid } } }) ?? ''
			);
		},
		qr: qrOverlay as QrAction,
		openImage: openImageViewer,
		playVideo: (id) => videoPlayer.show(id),
		// Browser reads of cards the page loaded nothing for: no recorder, the standard origins.
		liveSources: () =>
			(live ??= sourceReader({
				ownerDid: did,
				allowedOrigins: DEFAULT_ALLOWED_ORIGINS,
				cache: memoryCache()
			})),
		async morePosts(actor, cursor) {
			const target = actor.startsWith('did:')
				? (actor as Did)
				: await resolveHandle({ handle: actor as Handle }).catch(() => did as Did);
			return getAuthorFeed({ did: target, filter: 'posts_no_replies', limit: 20, cursor });
		},
		post: BlueskyPost as PageViewHost['post'],
		isOwner: () => user.isLoggedIn && user.did === did,
		login() {
			if (user.isLoggedIn && user.profile) {
				goto('/' + getHandleOrDid(user.profile) + '/edit', {});
			} else {
				atProtoLoginModalState.show();
			}
		}
	};
}
