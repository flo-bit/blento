import { beforeEach, describe, expect, it, vi } from 'vitest';

const state = vi.hoisted(() => ({ dev: false, config: undefined as any }));
vi.mock('$app/env', () => ({
	get dev() {
		return state.dev;
	},
	building: false
}));
vi.mock('$app/env/private', () => ({ DEV_OAUTH_PORT: '' }));
vi.mock('@svelte-atproto/oauth/server', () => ({
	createAtprotoAuth: (config: unknown) => ((state.config = config), {})
}));
vi.mock('../identity', () => ({ createHandleResolver: () => undefined }));

const kv = { get: vi.fn(), put: vi.fn(), delete: vi.fn(), list: vi.fn() };

async function stores(bindings: Record<string, unknown> = {}) {
	vi.resetModules();
	Object.assign((await import('cloudflare:workers')).env, bindings);
	(await import('./oauth')).getAuth();
	return state.config as { sessions: () => unknown; states: () => unknown };
}

describe('OAuth stores', () => {
	beforeEach(() => {
		state.dev = false;
	});

	it('throws outside dev when no session or state binding exists', async () => {
		const { sessions, states } = await stores();
		expect(sessions).toThrow(/OAUTH_DB or OAUTH_SESSIONS binding/);
		expect(states).toThrow(/OAUTH_STATES binding/);
	});

	it('uses KV when bound', async () => {
		const { sessions, states } = await stores({ OAUTH_SESSIONS: kv, OAUTH_STATES: kv });
		expect(sessions()).toBeTruthy();
		expect(states()).toBeTruthy();
	});

	it('keeps memory stores in dev', async () => {
		state.dev = true;
		const { sessions, states } = await stores();
		expect(sessions()).toBeTruthy();
		expect(states()).toBeTruthy();
	});
});
