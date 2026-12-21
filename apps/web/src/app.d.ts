import type {
	KVNamespace,
	D1Database,
	ExecutionContext,
	CacheStorage,
	AnalyticsEngineDataset,
	Queue,
	R2Bucket
} from '@cloudflare/workers-types';
import type { RenderMessage } from '#lib/atmo/store/queue.ts';
import type { OAuthSession, Client, Did } from '@svelte-atproto/oauth/server';

// See https://svelte.dev/docs/kit/types#app.d.ts
// for information about these interfaces
declare global {
	namespace App {
		// interface Error {}
		interface Locals {
			session: OAuthSession | null;
			client: Client | null;
			did: Did | null;
			/** A page.atmo site's theme stylesheet; hooks.server.ts adds it to the page and the CSP. */
			themeCss?: string;
		}
		// interface PageData {}
		interface PageState {
			guestTemplates?: string;
		}
		interface Platform {
			env: {
				USER_DATA_CACHE: KVNamespace;
				OG_IMAGES?: R2Bucket;
				WORKER_VERSION?: { id: string };
				STICKER_CATALOG?: Pick<typeof globalThis, 'fetch'>;
				/** tools-atmo's media service (TMDB facts for review cards). Absent locally and in tests. */
				TOOLS_MEDIA?: Pick<typeof globalThis, 'fetch'>;
				CUSTOM_DOMAINS: KVNamespace;
				OAUTH_SESSIONS: KVNamespace;
				OAUTH_STATES: KVNamespace;
				/** OAuth sessions, in a database of their own. KV (above) is used without it. */
				OAUTH_DB?: D1Database;
				DB: D1Database;
				/** Free subdomain claims (migrations/subdomains). Only where PUBLIC_SUBDOMAINS is on. */
				SUBDOMAINS_DB?: D1Database;
				ANALYTICS: AnalyticsEngineDataset;
				PRODUCT_EVENTS?: AnalyticsEngineDataset;
				CLIENT_ASSERTION_KEY: string;
				COOKIE_SECRET: string;
				CRON_SECRET: string;
				/** The page store (lib/atmo/store/). Absent where it is not set up. */
				PAGES?: KVNamespace;
				/** The page store's state (`render_site`, `render_dep`); not rotated with `DB`. */
				RENDER_DB?: D1Database;
				/** Store renders, one site per message (lib/atmo/store/queue.ts). */
				RENDER_QUEUE?: Queue<RenderMessage>;
				/** `POST /api/render/all` (`X-Render-Secret`). */
				RENDER_SECRET?: string;
				/** "1": public site pages are served from `PAGES` (lib/atmo/store/serve.ts). */
				PAGE_STORE?: string;
				/** `_app/immutable/*` of earlier builds, for stored pages (asset-archive.ts). */
				ASSETS_ARCHIVE?: R2Bucket;
			};
			ctx: Pick<ExecutionContext, 'waitUntil'>;
			caches?: CacheStorage & { default: Cache };
		}
	}
}

import type {} from '@atcute/atproto';
import type {} from '@atcute/bluesky';
import type {} from './lexicon-types';

export {};
