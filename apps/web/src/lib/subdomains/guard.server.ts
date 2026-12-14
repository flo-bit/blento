import { PUBLIC_ATMO_WRITE, PUBLIC_ATMO_WRITE_DIDS } from '$app/env/public';
import { canWriteAtmo } from '#lib/atmo/flags.ts';
import { siteHost } from './host.ts';

/** The editor can outlive a session change. Never apply or reveal a different site's settings. */
export function domainGuard(request: Request, did: string) {
	if (request.headers.get('x-expected-did') !== did)
		return { error: 'Account changed. Reload the editor.', status: 409 };
	if (siteHost(request) || !canWriteAtmo({ PUBLIC_ATMO_WRITE, PUBLIC_ATMO_WRITE_DIDS }, did))
		return { error: 'Domains are unavailable for this account.', status: 403 };
}
