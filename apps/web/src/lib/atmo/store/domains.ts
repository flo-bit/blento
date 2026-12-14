/**
 * Custom domains and the page store. `CUSTOM_DOMAINS` maps `<domain>` → DID (read by every
 * request on the domain) and, since step 5, `did:<did>` → domain, so a render finds the site's
 * `h:<domain>` variant without a canonical URL. Keys with `:` never collide with host names.
 * Activating or removing a domain enqueues the site, so the variant is rendered or dropped.
 */
import type { KVNamespace } from '@cloudflare/workers-types';
import { domainKey } from './render.ts';
import type { RenderMessage } from './queue.ts';

type Queue = { send(body: RenderMessage): Promise<unknown> };

/** After `<domain>` → `did` was written. */
export async function domainActivated(
	kv: KVNamespace,
	did: string,
	domain: string,
	queue: Queue | undefined,
	previous?: string | null
) {
	// Keep the old host with the new reverse key until its forward mapping is gone.
	// No separate status write that can be lost when a switch is interrupted.
	if (previous && previous !== domain)
		await kv.put(domainKey(did), domain, { metadata: { previous } });
	else await kv.put(domainKey(did), domain);
	await queue
		?.send({ did, reason: 'domain', customDomains: [domain] })
		.catch((error) => console.error('enqueue after domain activation failed', error));
}

/** After `<domain>` was deleted for `did`. The reverse key goes only when it names that domain. */
export async function domainRemoved(
	kv: KVNamespace,
	did: string,
	domain: string,
	queue: Queue | undefined
) {
	if ((await kv.get(domainKey(did))) === domain) await kv.delete(domainKey(did));
	// A full render drops the variant (and deletes its copies) once the domain is unbound.
	await queue
		?.send({ did, reason: 'domain' })
		.catch((error) => console.error('enqueue after domain removal failed', error));
}
