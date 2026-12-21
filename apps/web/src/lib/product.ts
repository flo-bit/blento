/** One token per counter. Never append details from the page, account or request. */
export const productOrigin = 'https://atmo.page';
export const productPath = '/api/product-event';
const counters = [
	'home',
	'start_template',
	'start_blank',
	'start_blento',
	'first_edit',
	'publish_intent',
	'sign_in_start',
	'first_publish',
	'update',
	'share_copy',
	'share_native'
] as const;
export type Counter = (typeof counters)[number];

export function isCounter(value: unknown): value is Counter {
	return typeof value === 'string' && counters.some((counter) => counter === value);
}

export function count(counter: Counter) {
	try {
		if (import.meta.env.DEV || location.origin !== productOrigin || !isCounter(counter)) return;
		void fetch(productOrigin + productPath, {
			method: 'POST',
			mode: 'same-origin',
			credentials: 'omit',
			referrerPolicy: 'no-referrer',
			redirect: 'error',
			keepalive: true,
			headers: { 'X-Atmo-Event': counter }
		}).catch(() => {});
	} catch {
		// No analytics failure should interrupt an edit or navigation.
	}
}
