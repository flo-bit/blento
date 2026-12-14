import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import type { GenericSchema } from 'valibot';
import { editorViews, getMyAnalytics } from './analytics.remote.ts';

const locals = vi.hoisted(() => ({ did: '' }));
vi.mock('$app/server', async () => {
	const v = await import('valibot');
	return {
		getRequestEvent: () => ({ locals }),
		command: (schema: GenericSchema, handler: (input: unknown) => unknown) =>
			Object.assign(async (input: unknown) => handler(v.parse(schema, input)), {
				__: { type: 'command' }
			}),
		query: (handler: () => unknown) => Object.assign(handler, { __: { type: 'query' } })
	};
});
vi.mock('$app/env/private', () => ({
	ANALYTICS_DATASET: 'test_views',
	CLOUDFLARE_ACCOUNT_ID: 'example',
	CLOUDFLARE_API_TOKEN: 'offline'
}));
const owner = 'did:example:owner';
const request = vi.fn();
beforeEach(() => {
	locals.did = owner;
	vi.stubGlobal(
		'fetch',
		request
			.mockReset()
			.mockImplementation(async () => Response.json({ data: [{ day: '4', week: 20, month: 106 }] }))
	);
});
afterEach(() => vi.unstubAllGlobals());

it('only reads the current owner’s totals, not breakdowns or another session’s site', async () => {
	for (const did of ['', 'did:example:other']) {
		locals.did = did;
		expect((await editorViews(owner)).available).toBe(false);
	}
	expect(request).not.toHaveBeenCalled();
	locals.did = owner;
	expect(await editorViews(owner)).toEqual({ available: true, day: 4, week: 20, month: 106 });
	expect(request).toHaveBeenCalledTimes(1);
	expect(request.mock.calls[0][1].body).toContain(`index1 = '${owner}'`);
});

it('preserves the original full query and distinguishes missing data from zero views', async () => {
	expect((await getMyAnalytics()).available).toBe(true);
	expect(request).toHaveBeenCalledTimes(4);
	request.mockResolvedValueOnce(Response.json({ data: [] }));
	expect(await editorViews(owner)).toEqual({ available: true, day: 0, week: 0, month: 0 });
	const log = vi.spyOn(console, 'error').mockImplementation(() => {});
	try {
		request.mockRejectedValueOnce(new Error('offline'));
		expect((await editorViews(owner)).available).toBe(false);
	} finally {
		log.mockRestore();
	}
});
