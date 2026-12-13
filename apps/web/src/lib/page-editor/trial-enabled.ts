import { dev } from '$app/env';
import {
	PUBLIC_HOMEPAGE,
	PUBLIC_EDITOR,
	PUBLIC_ATMO_WRITE,
	PUBLIC_ATMO_WRITE_DIDS
} from '$app/env/public';

// Don't offer a dead end while signed-in editing is still allowlisted.
export const trialEnabled =
	dev ||
	(PUBLIC_HOMEPAGE === '1' &&
		PUBLIC_EDITOR === 'v3' &&
		PUBLIC_ATMO_WRITE === '1' &&
		PUBLIC_ATMO_WRITE_DIDS === undefined);
