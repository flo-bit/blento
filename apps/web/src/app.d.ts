import type {
	KVNamespace,
	D1Database,
	ExecutionContext,
	CacheStorage,
	AnalyticsEngineDataset,
	R2Bucket
} from '@cloudflare/workers-types';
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
		// interface PageState {}
		interface Platform {
			env: {
				USER_DATA_CACHE: KVNamespace;
				OG_IMAGES?: R2Bucket;
				WORKER_VERSION?: { id: string };
				CUSTOM_DOMAINS: KVNamespace;
				OAUTH_SESSIONS: KVNamespace;
				OAUTH_STATES: KVNamespace;
				/** OAuth sessions, in a database of their own. KV (above) is used without it. */
				OAUTH_DB?: D1Database;
				DB: D1Database;
				/** Free subdomain claims (migrations/subdomains). Only where PUBLIC_SUBDOMAINS is on. */
				SUBDOMAINS_DB?: D1Database;
				ANALYTICS: AnalyticsEngineDataset;
				CLIENT_ASSERTION_KEY: string;
				COOKIE_SECRET: string;
				CRON_SECRET: string;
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
