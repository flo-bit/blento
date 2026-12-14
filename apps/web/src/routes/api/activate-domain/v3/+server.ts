import { json, type RequestEvent } from '@sveltejs/kit';
import { isDid } from '@atcute/lexicons/syntax';
import { getClient } from '#lib/atproto/methods.ts';
import { strictReader } from '#lib/atmo/read.server.ts';
import { domainKey } from '#lib/atmo/store/render.ts';
import { domainActivated, domainRemoved } from '#lib/atmo/store/domains.ts';
import { verifyDomainDns } from '#lib/helpers/dns.ts';
import { isDidBlocked } from '#lib/helpers/moderation.ts';
import { getPlatform } from '#lib/server/platform.ts';
import { canonicalHost, customHost, DNS_TARGET } from '#lib/subdomains/domains.ts';
import { domainGuard } from '#lib/subdomains/guard.server.ts';

const reply = (data: object, status = 200) =>
	json(data, { status, headers: { 'cache-control': 'private, no-store' } });
const fail = (error: string, status = 400) => reply({ error }, status);
const stale = () => fail('Domain changed. Reopen Domains to check it.', 409);

async function manage({ request, locals }: RequestEvent) {
	const did = locals.did;
	if (!did || !isDid(did)) return fail('Sign in again.', 401);
	const denied = domainGuard(request, did);
	if (denied) return fail(denied.error, denied.status);
	if (
		isDidBlocked(did) ||
		(request.method !== 'GET' && request.headers.get('origin') !== new URL(request.url).origin)
	)
		return fail('Not allowed.', 403);
	const env = getPlatform()?.env;
	const kv = env?.CUSTOM_DOMAINS;
	if (!kv) return fail('Custom domains are unavailable.', 503);
	const body = request.method === 'GET' ? null : await request.json().catch(() => null);
	const domain = customHost(body?.domain);
	if (request.method !== 'GET' && !domain) return fail('Enter a domain name.');
	try {
		// The reverse key is a hint, not proof. Older registrations may only have a forward key.
		const owned = async (host?: string) => (host && (await kv.get(host)) === did ? host : null);
		const binding = await kv.getWithMetadata<{ previous?: string }>(domainKey(did));
		const active = await owned(customHost(binding.value));
		// Metadata alone never grants access. When the old mapping disappears, the hint
		// is inert and need not be cleared with a second write to the same KV key.
		const prior = customHost(binding.metadata?.previous);
		const remaining = active && prior && prior !== active ? await owned(prior) : null;
		if (request.method === 'DELETE' && domain) {
			const cleanup = body.action === 'cleanup';
			if (
				cleanup
					? !active || remaining !== domain || active !== body.previous
					: !!remaining ||
						body.action !== 'disconnect' ||
						domain !== body.previous ||
						(active && active !== domain)
			)
				return stale();
			if (!(await owned(domain))) return stale();
			await kv.delete(domain);
			if (!cleanup) await domainRemoved(kv, did, domain, env.RENDER_QUEUE);
			return reply({ success: true });
		}
		if (domain) {
			if (body.action !== 'verify' && body.action !== 'activate') return fail('Invalid action.');
			const dns = await verifyDomainDns(domain, DNS_TARGET);
			if (!dns.ok) return fail([dns.error, dns.hint].filter(Boolean).join(' '));
		}
		const read = strictReader(await getClient({ did }), did);
		const site = await read.get('page.atmo.site', 'self');
		const published =
			site?.uri === `at://${did}/page.atmo.site/self`
				? canonicalHost(site.value.canonicalUrl)
				: undefined;
		async function current() {
			if (active) return active;
			const legacy =
				(await read.get('app.blento.page', 'blento.self')) ??
				(await read.get('site.standard.publication', 'blento.self'));
			return (await owned(canonicalHost(legacy?.value.url))) ?? (await owned(published));
		}
		if (!domain)
			return reply({ active: await current(), published, remaining: remaining ?? undefined });
		if (remaining)
			return fail('Disconnect the previous domain first. Reopen Domains to retry.', 409);
		if (body.action === 'activate' && published !== domain)
			return fail('Publish this domain first, then return to Domains to connect it.', 409);
		const previous = await current();
		const owner = await kv.get(domain);
		if (owner && owner !== did) return fail('This domain is connected to another account.', 409);
		if (body.previous !== previous) return stale();
		if (body.action === 'verify') return reply({ success: true });
		// Keep the previous forward mapping until both new keys have been written. A retry
		// after a reverse-key failure can finish the registration without rewriting the host.
		if (!owner) await kv.put(domain, did);
		await domainActivated(kv, did, domain, env.RENDER_QUEUE, previous);
		if (previous && previous !== domain) {
			try {
				// Never delete the newly written reverse key based on an eventually consistent read.
				if (await owned(previous)) await kv.delete(previous);
			} catch {
				return reply({ success: true, remaining: previous });
			}
		}
		return reply({ success: true });
	} catch {
		return fail('Couldn’t confirm the domain status. Reopen Domains and try again.', 503);
	}
}

export const GET = manage;
export const POST = manage;
export const DELETE = manage;
