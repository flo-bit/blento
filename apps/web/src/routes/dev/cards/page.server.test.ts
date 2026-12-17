import { describe, expect, it, vi } from 'vitest';

describe('/dev/cards', () => {
	it('is a 404 outside development', async () => {
		vi.resetModules();
		vi.doMock('$app/env', () => ({ dev: false }));
		const { load } = await import('./+page.server.ts');
		expect(() => load()).toThrow(expect.objectContaining({ status: 404 }));
	});
});
