import { expect, it, vi } from 'vitest';
import { DELETE } from './+server.ts';

const logout = vi.hoisted(() => vi.fn());
vi.mock('#lib/atproto/server/oauth.ts', () => ({ getAuth: () => ({ api: { logout } }) }));
const origin = 'https://atmo.page';
const owner = 'did:example:owner';
function signOut(did: string | null, expected = owner, from = origin) {
	const request = new Request(`${origin}/api/session`, {
		method: 'DELETE',
		headers: { origin: from, 'x-expected-did': expected }
	});
	return DELETE({ request, locals: { did } } as unknown as Parameters<typeof DELETE>[0]);
}

it('only revokes the expected owner on the same request, without a separate identity check', async () => {
	expect((await signOut('did:example:other')).status).toBe(409);
	expect((await signOut(null)).status).toBe(409);
	expect((await signOut(owner, '')).status).toBe(409);
	expect((await signOut(owner, owner, 'https://other.atmo.page')).status).toBe(403);
	expect(logout).not.toHaveBeenCalled();
	logout.mockRejectedValueOnce(new Error('unavailable'));
	await expect(signOut(owner)).rejects.toThrow('unavailable');
	expect(await (await signOut(owner)).json()).toEqual({ ok: true });
	expect(logout).toHaveBeenCalledTimes(2);
});
