/** `listAll`: a listing read from both ends at once has the records, in the order, of one read. */
import { describe, expect, it, vi } from 'vitest';

const { pages } = vi.hoisted(() => ({ pages: { get: vi.fn() } }));
vi.mock('#lib/atproto/index.ts', () => ({
	getClient: async () => pages,
	getRecord: vi.fn(),
	resolveHandle: vi.fn()
}));
vi.mock('./SembleCollectionCard.svelte', () => ({ default: {} }));
vi.mock('./CreateSembleCollectionCardModal.svelte', () => ({ default: {} }));
vi.mock('../../_settings/SourceSettings.svelte', () => ({ default: {} }));

const { listAll } = await import('./index.ts');

/** A PDS with `count` records, newest (highest rkey) first, 100 per page. */
function pds(
	count: number,
	{ reverse = true, failAt }: { reverse?: boolean; failAt?: number } = {}
) {
	const all = Array.from({ length: count }, (_, i) => ({
		uri: `at://did:plc:x/network.cosmik.card/3k${String(count - i).padStart(6, '0')}`,
		value: {}
	}));
	let served = 0;
	pages.get.mockImplementation(
		async (_nsid: string, { params }: { params: Record<string, unknown> }) => {
			if (failAt !== undefined && ++served > failAt) return { ok: false, status: 502, data: {} };
			const list = params.reverse && reverse ? [...all].reverse() : all;
			const start = Number(params.cursor ?? 0);
			const records = list.slice(start, start + 100);
			const next = start + 100 < list.length ? String(start + 100) : undefined;
			return { ok: true, status: 200, data: { records, cursor: next } };
		}
	);
	return all;
}

describe('listAll', () => {
	it.each([0, 1, 99, 100, 101, 250, 4700, 4701])('%i records: all of them, in order', async (n) => {
		const all = pds(n);
		pages.get.mockClear();
		expect(await listAll('did:plc:x', 'network.cosmik.card')).toEqual(all);
		// Both ends at once: about half the pages one after another.
		if (n > 200) expect(pages.get.mock.calls.length).toBeLessThanOrEqual(Math.ceil(n / 100) + 3);
	});

	it('a PDS that ignores `reverse` is read from one end', async () => {
		const all = pds(350, { reverse: false });
		expect(await listAll('did:plc:x', 'network.cosmik.card')).toEqual(all);
	});

	it('a failed page ends the listing as the serial read did', async () => {
		pds(800, { failAt: 4 });
		const got = await listAll('did:plc:x', 'network.cosmik.card');
		expect(got.length).toBeGreaterThan(0);
		expect(got.length).toBeLessThan(800);
	});
});
