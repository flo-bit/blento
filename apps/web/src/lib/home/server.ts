import { PUBLIC_IS_SELFHOSTED } from '$app/env/public';
import { UpdatedBlentosCardDefitition } from '#lib/cards/special/UpdatedBlentos/index.ts';
import type { CacheService } from '#lib/helpers/cache.ts';
import type { Did } from '@atcute/lexicons';
import { PUBLIC_HANDLE } from '$app/env/public';
import { BSKY_API_URL } from '#lib/atproto/settings.ts';
import { loadLatestPost, smallAvatar, type HomePost } from './post';

/**
 * `/` is the product's homepage only on the hosted site itself. A custom domain's `/` is that
 * person's page, and a self-hosted instance shows its owner (`PUBLIC_HANDLE`).
 */
export function isHomepage({ request }: { request: Request }): boolean {
	return !request.headers.has('X-Custom-Domain') && !PUBLIC_IS_SELFHOSTED;
}

export type HomeSite = { did: string; handle: string; displayName?: string; avatar?: string };

export type HomeData = { home: true; sites: HomeSite[]; post?: HomePost };

/** What the homepage's live cards show: recently updated pages (from the index) and a real post. */
export async function loadHome(
	cache: CacheService | undefined,
	platform: App.Platform | undefined
): Promise<HomeData> {
	const read = async () => {
		const [sites, post] = await Promise.all([
			Promise.resolve(
				UpdatedBlentosCardDefitition.loadDataServer?.([], {
					did: '' as Did,
					handle: '',
					platform
				})
			).catch(() => []),
			loadLatestPost(PUBLIC_HANDLE || 'blento.app', BSKY_API_URL, AbortSignal.timeout(4000)).catch(
				() => undefined
			)
		]);
		return {
			sites: ((sites ?? []) as HomeSite[]).map(({ did, handle, displayName, avatar }) => ({
				did,
				handle,
				displayName,
				avatar: smallAvatar(avatar)
			})),
			post
		};
	};

	try {
		const data = cache
			? await cache.swr('card-data', 'home:v2', read, {
					ttl: 5 * 60,
					waitUntil: platform?.ctx?.waitUntil
				})
			: await read();
		return { home: true, ...data };
	} catch (error) {
		console.error('homepage data failed', error);
		return { home: true, sites: [] };
	}
}
