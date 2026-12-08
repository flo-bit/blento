/**
 * `Server-Timing` for page renders: how long the phases of `load` took (spans only; nothing is
 * patched or counted). `hooks.server.ts` installs an AsyncLocalStorage and starts one record per
 * request; `span` adds a phase. Without a record (tests, the browser), `span` just runs `fn`.
 */

interface Als<S> {
	getStore(): S | undefined;
	run<R>(store: S, fn: () => R): R;
}

export interface Timing {
	t0: number;
	/** Phase name → [start, end] in ms after `t0`; a phase that runs more than once keeps its widest. */
	spans: Map<string, [number, number]>;
}

let als: Als<Timing> | undefined;

/** Server only, once. */
export function installTiming(storage: Als<unknown>) {
	als ??= storage as Als<Timing>;
}

export function startTiming<T>(fn: () => T): { timing: Timing; result: T } {
	const timing: Timing = { t0: performance.now(), spans: new Map() };
	return { timing, result: als ? als.run(timing, fn) : fn() };
}

/** Runs `fn` as the phase `name` of the current request. */
export async function span<T>(name: string, fn: () => Promise<T>): Promise<T> {
	const timing = als?.getStore();
	if (!timing) return fn();
	const start = performance.now() - timing.t0;
	try {
		return await fn();
	} finally {
		const end = performance.now() - timing.t0;
		const known = timing.spans.get(name);
		timing.spans.set(
			name,
			known ? [Math.min(known[0], start), Math.max(known[1], end)] : [start, end]
		);
	}
}

/**
 * The header value: each phase, then `ssr` (from the end of `load` to the response) and `total`.
 * Undefined when the request rendered no page.
 */
export function serverTiming(timing: Timing, total: number): string | undefined {
	const load = timing.spans.get('load');
	if (!load) return undefined;
	const parts = [...timing.spans]
		.filter(([name]) => name !== 'load')
		.map(([name, [start, end]]) => `${name};dur=${(end - start).toFixed(1)}`);
	parts.push(`ssr;dur=${(total - load[1]).toFixed(1)}`, `total;dur=${total.toFixed(1)}`);
	return parts.join(', ');
}
