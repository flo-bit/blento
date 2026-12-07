import type { Handle } from '@sveltejs/kit/hooks';
import { building } from '$app/env';
import { RELOGIN_COOKIE, getAuth } from '#lib/atproto/server/oauth.ts';
import { getPlatform } from '#lib/server/platform.ts';
import { isDidBlocked } from '#lib/helpers/moderation.ts';
import { isProbePath } from '#lib/helpers/probe-paths.ts';
import { resolvePublicPage } from '#lib/helpers/public-page-cache.ts';
import {
	isUnderSubdomainRoot,
	onCanonical,
	siteHostname,
	subdomainRoot
} from '#lib/subdomains/host.ts';
import { SITE } from '#lib/atproto/settings.ts';
import { withStyleHashes } from '#lib/helpers/csp.ts';
import { sha256 } from '#lib/atmo/theme.ts';

/** Paths that belong to the canonical site only; a free subdomain sends them there. */
const CANONICAL_ONLY = /^\/(?:oauth(?:\/|-client-metadata\.json$)|login$|api\/subdomain$)/;

export const handle: Handle = async ({ event, resolve }) => {
	// Cheap fallback for alternate hosts/proxies that do not pass through the zone WAF.
	if (isProbePath(event.url.pathname)) {
		return new Response('Not found', { status: 404, headers: { 'Cache-Control': 'no-store' } });
	}
	if (
		building ||
		(event.url.pathname === '/healthz' && ['GET', 'HEAD'].includes(event.request.method))
	) {
		return resolve(event);
	}

	const respond: Parameters<Handle>[0]['resolve'] = async (event) => {
		if (isDidBlocked(event.locals.did)) {
			return new Response('Forbidden', {
				status: 403,
				headers: { 'Cache-Control': 'private, no-store' }
			});
		}
		return resolvePublicPage(
			event,
			async () => {
				// A page.atmo site's theme stylesheet (lib/atmo/page.server.ts), allowed by its hash.
				const response = await resolve(event, {
					transformPageChunk: ({ html }) =>
						event.locals.themeCss
							? html.replace(
									'</head>',
									`<style data-atmo-theme>${event.locals.themeCss}</style></head>`
								)
							: html
				});
				const theme = event.locals.themeCss;
				return theme ? withStyleHashes(response, [await sha256(theme)]) : response;
			},
			getPlatform()
		);
	};

	// Free subdomains (<name>.atmo.page) only serve public pages. No session is ever restored or
	// set there: sign-in, cookies and the editor stay on the canonical origin (host-only cookies).
	if (isUnderSubdomainRoot(event.url.hostname)) {
		const canonical = SITE || `https://${subdomainRoot()}`;
		if (siteHostname(event.url) === `www.${subdomainRoot()}`) {
			return redirect(onCanonical(canonical, event.url.pathname, event.url.search));
		}
		if (CANONICAL_ONLY.test(event.url.pathname)) {
			return redirect(onCanonical(canonical, '/login'));
		}
		event.locals.did = event.locals.session = event.locals.client = null;
		return respond(event);
	}

	// A session cookie from before the switch to @svelte-atproto/oauth holds a bare DID. The
	// library rejects and clears it; remember that, so the login page can say why.
	if (event.cookies.get('did')?.startsWith('did:')) {
		event.cookies.set(RELOGIN_COOKIE, '1', { path: '/', maxAge: 60 * 60 * 24 * 30 });
	}

	// The library owns the OAuth routes, the signed session cookie, restoration and revocation,
	// and fills event.locals.{ did, session, client }.
	const auth = authHandle();
	if (auth) return auth({ event, resolve: respond });

	// Sign-in is not configured (no COOKIE_SECRET): public pages still render, signed out.
	event.locals.did = event.locals.session = event.locals.client = null;
	return respond(event);
};

function redirect(location: URL) {
	return new Response(null, {
		status: 303,
		headers: { Location: location.href, 'Cache-Control': 'no-store' }
	});
}

let warned = false;
function authHandle() {
	try {
		return getAuth().handle;
	} catch (error) {
		if (!warned) console.error('Sign-in is unavailable:', (error as Error).message);
		warned = true;
	}
}
