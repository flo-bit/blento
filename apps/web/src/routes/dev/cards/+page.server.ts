import { dev } from '$app/env';
import { error } from '@sveltejs/kit';

// The card playground (docs/Testing.md): local development only, a 404 anywhere else.
export const load = () => {
	if (!dev) error(404);
	return {};
};
