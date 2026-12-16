import { dev } from '$app/env';
import { error } from '@sveltejs/kit';

// The card showcase (docs/Testing.md): local development only.
export const load = () => {
	if (!dev) error(404);
	return {};
};
