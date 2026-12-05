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
	'app.blento.comment',
	'app.blento.guestbook.entry',
	'site.standard.publication',
	'site.standard.document',
	'xyz.statusphere.status',
	'community.lexicon.calendar.rsvp',
	'community.lexicon.calendar.event',
	'app.nearhorizon.actor.pronouns'
] as const;

export type AllowedCollection = (typeof collections)[number];

// Collections the server will accept in putRecord/createRecord/deleteRecord.
// Superset of `collections` — includes collections we can write via the OAuth
// scope granted by the PDS but don't need to list explicitly in our scope
// request (e.g. app.bsky.feed.post for cross-posting).
export const writableCollections = [...collections, 'app.bsky.feed.post'] as const;

// which PDS to use for signup
const devPDS = 'https://pds.rip/';
const prodPDS = 'https://selfhosted.social/';
export const signUpPDS = PUBLIC_SIGNUP_PDS_URL || (dev ? devPDS : prodPDS);

// Override these together when running against an isolated AT Protocol network.
export const PLC_URL = PUBLIC_PLC_URL || 'https://plc.directory';

export const BSKY_API_URL = PUBLIC_BSKY_API_URL || 'https://public.api.bsky.app';
export const CDN_URL = PUBLIC_CDN_URL || 'https://cdn.bsky.app';

// where to redirect after oauth login/signup
export const REDIRECT_PATH = '/oauth/callback';

export const DOH_RESOLVER = PUBLIC_DOH_URL || 'https://mozilla.cloudflare-dns.com/dns-query';
