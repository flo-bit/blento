import { describe, expect, it } from 'vitest';
import { readCapped } from './sources.ts';

const stream = (chunks: number, size: number) => {
	let sent = 0;
	let cancelled = false;
	const body = new ReadableStream<Uint8Array>({
		pull(controller) {
			if (sent++ >= chunks) return controller.close();
			controller.enqueue(new Uint8Array(size).fill(97));
		},
		cancel() {
			cancelled = true;
		}
	});
	return { response: new Response(body), cancelled: () => cancelled, sent: () => sent };
};

describe('readCapped', () => {
	it('reads a body under the limit', async () => {
		expect(await readCapped(new Response('{"a":1}'), 100)).toBe('{"a":1}');
	});

	it('stops reading once the body passes the limit', async () => {
		const s = stream(1000, 1000);
		expect(await readCapped(s.response, 5000)).toBeUndefined();
		expect(s.cancelled()).toBe(true);
		expect(s.sent()).toBeLessThan(10);
	});

	it('refuses a declared length over the limit without reading', async () => {
		const response = new Response('x', { headers: { 'content-length': '999999' } });
		expect(await readCapped(response, 100)).toBeUndefined();
	});
});
