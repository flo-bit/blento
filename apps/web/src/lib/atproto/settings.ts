import { dev } from '$app/env';

import {
	PUBLIC_DOMAIN,
	PUBLIC_SIGNUP_PDS_URL,
	PUBLIC_PLC_URL,
	PUBLIC_BSKY_API_URL,
	PUBLIC_CDN_URL,
	PUBLIC_DOH_URL
} from '$app/env/public';

export const SITE = PUBLIC_DOMAIN;

export const collections = [
	'app.blento.card',
	'app.blento.page',
	'app.blento.section',
	'app.blento.node',
	'app.blento.settings',
	'site.standard.publication',
	'site.standard.document',
	'xyz.statusphere.status',
	'community.lexicon.calendar.rsvp',
	'community.lexicon.calendar.event',
	'app.nearhorizon.actor.pronouns'
] as const;

export type AllowedCollection = (typeof collections)[number] | 'page.atmo.site' | 'page.atmo.page';

// page.atmo records (docs/phase-2.md, "Scopes"). Asked for at sign-in since the first deploy of
// atmo.page, so nobody consents again for the write path. The server accepts writes to them only
// where the write path is switched on (`canWriteAtmo`), and only records that pass
// `recordIssues` (`@atmo-dev/kit/page`, called in src/lib/atmo/write/guard.ts).
export const atmoCollections = ['page.atmo.site', 'page.atmo.page'] as const;

// What every sign-in asks for. Plain strings, so the login UI can share them with the server.
export const scopes = [
	'atproto',
	`repo?${[...collections, ...atmoCollections].map((c) => `collection=${c}`).join('&')}`,
	'blob?accept=*/*',
	// A service-auth token for the Bluesky video service: it uploads the transcoded blob to the
	// user's PDS with `com.atproto.repo.uploadBlob`. aud is '*' because each PDS has its own DID.
	'rpc?aud=*&lxm=com.atproto.repo.uploadBlob',
	// Guestbook posts, blog cross-posts and event shares.
	'include:app.bsky.authCreatePosts'
];

// Keep the existing grant for separately confirmed website deletion, not ordinary edits.
// Blog posts are documents, not modifications to the original Blento publication.
export const writableCollections = [
	...collections.filter((c) => !c.startsWith('app.blento.') && c !== 'site.standard.publication'),
	...atmoCollections,
	'app.bsky.feed.post'
] as const;

// which PDS to use for signup
const devPDS = 'https://pds.rip/';
const prodPDS = 'https://selfhosted.social/';
export const signUpPDS = PUBLIC_SIGNUP_PDS_URL || (dev ? devPDS : prodPDS);

// Override these together when running against an isolated AT Protocol network.
export const PLC_URL = PUBLIC_PLC_URL || 'https://plc.directory';

export const BSKY_API_URL = PUBLIC_BSKY_API_URL || 'https://public.api.bsky.app';
export const CDN_URL = PUBLIC_CDN_URL || 'https://cdn.bsky.app';

export const DOH_RESOLVER = PUBLIC_DOH_URL || 'https://mozilla.cloudflare-dns.com/dns-query';
