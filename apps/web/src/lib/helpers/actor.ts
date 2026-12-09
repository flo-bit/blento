import type { ActorIdentifier, Did, Handle } from '@atcute/lexicons';
import { DidNotFoundError } from '@atcute/identity-resolver';
import { SingleFlight } from './single-flight';
import type { CacheService } from './cache';
import { PUBLIC_HANDLE } from '$app/env/public';
import { resolveHandle } from '../atproto';
import { isDid, isHandle } from '@atcute/lexicons/syntax';
import type { D1Database } from '@cloudflare/workers-types';
import { claimedHandle, getDidDocument } from '../atproto/did-documents';
import { isDidBlocked } from './moderation';
import { siteHost } from '../subdomains/host';
import { resolveSubdomain } from '../subdomains/resolve';

/**
 * A handle's DID from the index (Contrail's `identities` table), checked both ways:
 * - handle → DID: the row. Contrail writes a handle only from a resolver that verifies it
 *   (Slingshot's mini-doc) or from a relay `#identity` event (the relay verifies it), and keeps
 *   the row current through those events. A row is used only while fresh: younger than the 24 h
 *   after which Contrail itself resolves it again. Two rows with the handle: not used.
 * - DID → handle: the DID document (from the cache shared with every other read, so usually no
 *   request) must still claim the handle in `alsoKnownAs`.
 * Anything else falls back to DNS and HTTP, as before.
 *
 * Contrail's `fetchAndSave` keeps the old handle with a new `resolved_at` when its resolver
 * fails, so a resolver outage can stretch the 24 h; the DID-document check above still applies.
 *
 * What this cannot see: a domain handle repointed to another account while the previous
 * account's document still claims it, and the new account unknown to the index. The freshness
 * limit bounds that to the row's age (under a day); such a handle is invalid for its old account
 * by the protocol's own rules, which is the misconfiguration the window covers.
 */
async function handleFromIndex(db: D1Database, handle: string): Promise<Did | undefined> {
	try {
		const row = await db
			.prepare('SELECT did, resolved_at FROM identities WHERE handle = ? LIMIT 2')
			.bind(handle)
			.all<{ did: string; resolved_at: number }>();
		const rows = row.results ?? [];
		// Two accounts with the same handle in the index: let the network decide.
		if (rows.length !== 1) return undefined;
		const [{ did, resolved_at }] = rows;
		if (!isDid(did) || !(Date.now() - Number(resolved_at) < INDEX_MAX_AGE_MS)) return undefined;
		return claimedHandle(await getDidDocument(did)) === handle ? did : undefined;
	} catch {
		return undefined;
	}
}

/** Contrail re-resolves identities older than a day; older rows are not used here either. */
const INDEX_MAX_AGE_MS = 24 * 60 * 60 * 1000;

const handles = new Map<string, { did: Did | undefined; expires: number }>();
const handleFlight = new SingleFlight();

async function resolveCachedHandle(
	handle: Handle,
	db: D1Database | undefined
): Promise<Did | undefined> {
	const key = handle.toLowerCase();
	const cached = handles.get(key);
	if (cached && cached.expires > Date.now()) return cached.did;
	return handleFlight.run(key, async () => {
		let did: Did | undefined = db ? await handleFromIndex(db, key) : undefined;
		try {
			did ??= await resolveHandle({ handle });
		} catch (err) {
			// Do not turn transient upstream failures into cached "not found" results.
			if (!(err instanceof DidNotFoundError)) throw err;
		}
		if (handles.size >= 512) handles.delete(handles.keys().next().value!);
		handles.set(key, { did, expires: Date.now() + (did ? 300_000 : 60_000) });
		return did;
	});
}

const HOSTNAME = /^(?:[a-z0-9](?:[a-z0-9-]*[a-z0-9])?\.)+[a-z0-9-]+$/;

export async function getActor({
	request,
	paramActor,
	platform,
	blockBoth = true
}: {
	request: Request;
	paramActor?: ActorIdentifier;
	platform: Readonly<App.Platform> | undefined;
	blockBoth?: boolean;
}): Promise<Did | undefined> {
	const site = siteHost(request);
	// Only a host name: `CUSTOM_DOMAINS` also holds `did:<did>` → domain (lib/atmo/store/domains.ts).
	const customDomain = site?.kind === 'custom' && HOSTNAME.test(site.host) ? site.host : undefined;
	let actor = paramActor;

	if (!actor) {
		const kv = platform?.env?.CUSTOM_DOMAINS;

		if (site?.kind === 'subdomain') {
			// A free subdomain (<name>.atmo.page); hosts without a valid name serve nothing.
			try {
				if (site.name) actor = (await resolveSubdomain(platform, site.name)) as ActorIdentifier;
			} catch (error) {
				console.error('failed to resolve subdomain', error);
			}
		} else if (kv && site?.kind === 'custom') {
			// A forwarded name that is not a host name (`did:…`, a port, a path) names no site.
			if (customDomain) {
				try {
					const did = await kv.get(customDomain);

					if (did) actor = did as ActorIdentifier;
				} catch (error) {
					console.error('failed to get custom domain kv', error);
				}
			}
		} else {
			actor = (PUBLIC_HANDLE || 'blento.app') as ActorIdentifier;
		}
	} else if (site && paramActor && blockBoth) {
		actor = undefined;
	}

	const did = isHandle(actor) ? await resolveCachedHandle(actor, platform?.env?.DB) : actor;

	return isDidBlocked(did) ? undefined : did;
}
