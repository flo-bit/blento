import { onMount } from 'svelte';

/**
 * The time, known only in the browser: undefined in the served HTML (which reads the same
 * whenever it is rendered) and until mount, then the current minute.
 */
export function useNow(running: () => boolean = () => true): {
	readonly value: number | undefined;
} {
	let now = $state<number>();
	onMount(() => {
		/* eslint-disable no-restricted-properties -- after mount, in the browser */
		now = Date.now();
		if (!running()) return;
		const timer = setInterval(() => (now = Date.now()), 60_000);
		/* eslint-enable no-restricted-properties */
		return () => clearInterval(timer);
	});
	return {
		get value() {
			return now;
		}
	};
}
