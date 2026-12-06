import { env } from 'cloudflare:workers';
import { building, dev } from '$app/env';
import { DEV_OAUTH_PORT } from '$app/env/private';
import { createAtprotoAuth, type AtprotoAuth } from '@svelte-atproto/oauth/server';
import { cloudflareD1Sessions, cloudflareKV } from '@svelte-atproto/oauth/server/stores/cloudflare';
import { memory } from '@svelte-atproto/oauth/server/stores/memory';
import { createHandleResolver } from '../identity';
import { PLC_URL, SITE, scopes, signUpPDS } from '../settings';

/** Set when a session from the previous sign-in code was dropped; read once by /login. */
export const RELOGIN_COOKIE = 'signed_out_by_update';

/** The D1 database that holds OAuth sessions and nothing else. */
export const OAUTH_DB = 'OAUTH_DB';

const bindings = env as Partial<App.Platform['env']>;
const d1Sessions = cloudflareD1Sessions(OAUTH_DB);
// In dev only, without any store binding: sessions then live in one isolate's memory.
const memorySessions = memory();
const memoryStates = memory({ ttl: 600_000 });

/** Outside dev, a missing store binding is a deployment error: fail instead of using memory. */
function devOnly<T>(store: T, binding: string): T {
	if (dev || building) return store;
	throw new Error(`Sign-in needs the ${binding} binding (see docs/Selfhosting.md, "Sign-in").`);
}

let auth: AtprotoAuth | undefined;

/**
 * The one OAuth client, for the canonical origin. Constructed lazily: Worker bindings are not
 * available while SvelteKit analyses the build. Custom domains have no client of their own;
 * people sign in on the canonical origin.
 */
export function getAuth(): AtprotoAuth {
	const loopback = dev && !bindings.CLIENT_ASSERTION_KEY;

	return (auth ??= createAtprotoAuth({
		// Dev without a key: loopback public client on the dev server's port.
		origin: loopback ? undefined : SITE || 'https://blento.app',
		devPort: Number(DEV_OAUTH_PORT || 5179),
		cookieSecret: bindings.COOKIE_SECRET,
		clientAssertionKey: bindings.CLIENT_ASSERTION_KEY,
		scope: scopes,
		signupPDS: signUpPDS,
		plc: PLC_URL,
		handleResolver: createHandleResolver(),
		// Sessions belong in the D1 database made for them: strongly consistent, with the refresh
		// lock in the same row. Without that binding they stay in KV, where a token refresh in one
		// location can be invisible to another for a while.
		sessions: () => {
			if (bindings.OAUTH_DB) return d1Sessions() ?? devOnly(memorySessions, OAUTH_DB);
			if (bindings.OAUTH_SESSIONS) return cloudflareKV(bindings.OAUTH_SESSIONS);
			return devOnly(memorySessions, `${OAUTH_DB} or OAUTH_SESSIONS`);
		},
		states: () =>
			bindings.OAUTH_STATES
				? cloudflareKV(bindings.OAUTH_STATES, { ttl: 600 })
				: devOnly(memoryStates, 'OAUTH_STATES')
	}));
}
