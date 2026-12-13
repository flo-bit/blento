import { error } from '@sveltejs/kit';
import { PUBLIC_ATMO_WRITE, PUBLIC_ATMO_WRITE_DIDS } from '$app/env/public';
import { canWriteAtmo } from '../flags.ts';

/** A tab can outlive its login. Check each editor command against this request's account. */
export function requireEditorWrite(did: string, expectedDid: string | undefined) {
	if (!expectedDid) error(400, 'Reopen the editor before publishing.');
	if (expectedDid !== did) {
		error(403, 'Your signed-in account changed. Switch back to the original account to publish.');
	}
	if (!canWriteAtmo({ PUBLIC_ATMO_WRITE, PUBLIC_ATMO_WRITE_DIDS }, did)) {
		error(403, 'Saving is turned off right now.');
	}
}
