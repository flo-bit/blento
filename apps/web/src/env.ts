import { defineEnvVars } from '@sveltejs/kit/env';

// Every variable is optional: the code that reads one supplies its default.
export const variables = defineEnvVars({
	PUBLIC_DOMAIN: { public: true, schema: (input) => input },
	CLOUDFLARE_ACCOUNT_ID: { schema: (input) => input },
	CLOUDFLARE_API_TOKEN: { schema: (input) => input },
	PUBLIC_IS_SELFHOSTED: { public: true, schema: (input) => input },
	PUBLIC_HANDLE: { public: true, schema: (input) => input },
	// "1": `/` on the canonical host is the product homepage (atmo.page), not PUBLIC_HANDLE's site.
	PUBLIC_HOMEPAGE: { public: true, schema: (input) => input },
	PUBLIC_ENABLE_NODE_MIGRATION: { public: true, schema: (input) => input },
	// "1": /<handle> keeps the renderer from before page.atmo (docs/phase-2.md). For comparisons.
	PUBLIC_LEGACY_VIEW: { public: true, schema: (input) => input },
	// The page.atmo editor and write path (docs/phase-2.md, "Flags"; src/lib/atmo/flags.ts).
	// "atmo": /<handle>/edit opens the page.atmo editor. Default: the legacy editor.
	PUBLIC_EDITOR: { public: true, schema: (input) => input },
	// "1": the atmo editor's save writes page.atmo records. Default: it does not save.
	PUBLIC_ATMO_WRITE: { public: true, schema: (input) => input },
	// Comma-separated DIDs. When set, the two switches above apply to these accounts only.
	PUBLIC_ATMO_WRITE_DIDS: { public: true, schema: (input) => input },
	// "1": `?preset=<id>` previews a site in another theme preset. Local checks only; on in `vite dev`.
	THEME_PREVIEW: { schema: (input) => input },
	LASTFM_API_KEY: { schema: (input) => input },
	// Analytics Engine dataset the stats panel reads (default blento_pageviews).
	ANALYTICS_DATASET: { schema: (input) => input },
	PUBLIC_GIPHY_API_TOKEN: { public: true, schema: (input) => input },
	PUBLIC_HANDLE_RESOLVER_URL: { public: true, schema: (input) => input },
	PUBLIC_SIGNUP_PDS_URL: { public: true, schema: (input) => input },
	PUBLIC_PLC_URL: { public: true, schema: (input) => input },
	PUBLIC_BSKY_API_URL: { public: true, schema: (input) => input },
	PUBLIC_CDN_URL: { public: true, schema: (input) => input },
	PUBLIC_DOH_URL: { public: true, schema: (input) => input },
	// Free subdomains (<name>.<PUBLIC_SUBDOMAIN_ROOT>): "true" turns them on.
	PUBLIC_SUBDOMAINS: { public: true, schema: (input) => input },
	PUBLIC_SUBDOMAIN_ROOT: { public: true, schema: (input) => input },
	DEV_OAUTH_PORT: { schema: (input) => input }
});
