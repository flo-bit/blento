import { json } from '@sveltejs/kit';
import { getPlatform } from '#lib/server/platform.ts';
import { isDidBlocked } from '#lib/helpers/moderation.ts';
import { PROBLEM_TEXT, nameProblem } from '#lib/subdomains/rules.ts';
import { subdomainUrl, subdomainsEnabled } from '#lib/subdomains/host.ts';
import {
	claimSubdomain,
	releaseSubdomain,
	subdomainOf,
	subdomainTaken
} from '#lib/subdomains/store.ts';
import { forgetSubdomain } from '#lib/subdomains/resolve.ts';
import { domainGuard } from '#lib/subdomains/guard.server.ts';

const noStore = { 'Cache-Control': 'private, no-store' };
const fail = (error: string, status: number) => json({ error }, { status, headers: noStore });

/** Signed in, on the canonical origin, with the feature and its database available. */
function guard(request: Request, did: string | null, write: boolean) {
	if (!subdomainsEnabled()) return { response: fail('Not available', 404) };
	if (!did) return { response: fail('Not authenticated', 401) };
	const v3 = new URL(request.url).searchParams.get('v') === '3';
	const denied = v3 && domainGuard(request, did);
	if (denied) return { response: fail(denied.error, denied.status) };
	// The session cookie is host-only and SameSite=Lax; a page on <name>.atmo.page is same-site,
	// so also require a same-origin request for changes.
	if (write && request.headers.get('origin') !== new URL(request.url).origin) {
		return { response: fail('Invalid origin', 403) };
	}
	if (isDidBlocked(did)) return { response: fail('Not available for this account', 403) };
	const db = getPlatform()?.env?.SUBDOMAINS_DB;
	if (!db) return { response: fail('Subdomains are not configured', 503) };
	return { db, did, v3 };
}

/** Own name, or `?name=` availability. */
export async function GET({ request, url, locals }) {
	const { response, db, did } = guard(request, locals.did, false);
	if (response) return response;
	const name = url.searchParams.get('name');
	if (name === null) {
		const current = await subdomainOf(db, did);
		return json({ name: current, url: current && subdomainUrl(current) }, { headers: noStore });
	}
	const problem = nameProblem(name);
	if (problem)
		return json({ available: false, error: PROBLEM_TEXT[problem] }, { headers: noStore });
	const taken = await subdomainTaken(db, name, did);
	return json({ available: !taken, error: taken ? 'Taken.' : undefined }, { headers: noStore });
}

export async function POST({ request, locals }) {
	const { response, db, did, v3 } = guard(request, locals.did, true);
	if (response) return response;
	const previous = request.headers.get('x-previous-name');
	if (v3 && !previous) return fail('Missing previous address.', 400);
	let name: unknown;
	let firstFor: unknown;
	try {
		({ name, firstFor } = await request.json());
	} catch {
		return fail('Invalid JSON body', 400);
	}
	if (typeof name !== 'string') return fail('Missing name', 400);
	const problem = nameProblem(name);
	if (problem) return fail(PROBLEM_TEXT[problem], 400);

	if (firstFor !== undefined && firstFor !== did)
		return fail('Account changed. Reload the editor.', 409);
	const result = await claimSubdomain(
		db,
		did,
		name,
		firstFor === did || (v3 && previous === '-')
			? 'claim'
			: v3 && previous
				? { previous }
				: 'claim-or-rename'
	);
	if (!result.ok) {
		return fail(result.reason === 'taken' ? 'Taken.' : 'This name is not available.', 409);
	}
	forgetSubdomain(did, result.name, result.previous);
	return json(
		{ name: result.name, url: subdomainUrl(result.name), previous: result.previous },
		{ headers: noStore }
	);
}

export async function DELETE({ request, locals }) {
	const { response, db, did, v3 } = guard(request, locals.did, true);
	if (response) return response;
	const expected = request.headers.get('x-previous-name');
	if (v3 && !expected) return fail('Missing previous address.', 400);
	const previous = await releaseSubdomain(db, did, v3 && expected ? expected : undefined);
	if (v3 && !previous) return fail('Address changed. Reopen Domains.', 409);
	forgetSubdomain(did, previous);
	return json({ previous }, { headers: noStore });
}
