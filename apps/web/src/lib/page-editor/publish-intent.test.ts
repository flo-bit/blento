import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { cancelPublish, publishFragment, publishReturn, takePublish } from './publish-intent.ts';
import { load } from '../../routes/(auth)/login/+page.server.ts';

vi.mock('#lib/atproto/server/oauth.ts', () => ({ RELOGIN_COOKIE: 'relogin' }));
vi.mock('#lib/atproto/methods.ts', () => ({
	getDetailedProfile: async () => ({ handle: 'mina.example' })
}));

const did = 'did:example:mina';
const revision = crypto.randomUUID();
const begin = () => new URL(publishReturn(revision), 'https://atmo.page');
function tab() {
	const store = new Map<string, string>();
	return {
		getItem: (key: string) => store.get(key),
		setItem: (key: string, value: string) => store.set(key, value),
		removeItem: (key: string) => store.delete(key)
	};
}

beforeEach(() => {
	vi.stubGlobal('sessionStorage', tab());
});
afterEach(() => {
	vi.unstubAllGlobals();
	vi.useRealTimers();
});

async function returned(url: URL) {
	try {
		await load({
			url,
			request: new Request(url),
			locals: { did },
			cookies: { get: () => undefined }
		} as unknown as Parameters<typeof load>[0]);
	} catch (redirect) {
		expect(redirect).toMatchObject({ status: 303 });
		return new URL((redirect as { location: string }).location, url);
	}
	throw new Error('Expected the signed-in redirect');
}

it('round trips a per-login nonce through the real /login redirect, not the revision or guest content', async () => {
	const url = begin();
	expect(url.pathname).toBe('/login');
	expect(url.href).not.toContain(revision);
	const destination = await returned(url);
	expect(destination.pathname).toBe('/mina.example/edit');
	expect(destination.search).toBe('');
	expect(takePublish(destination.hash, did)).toBe(revision);
	expect(takePublish(destination.hash, did)).toBeUndefined();
});

it.each(['auth_denied', 'auth_failed', 'permissions_missing'])(
	'does not adopt after %s with an older valid session',
	async (error) => {
		const url = begin();
		url.searchParams.set('error', error);
		const destination = await returned(url);
		expect(destination.hash).toBe('');
		expect(takePublish(destination.hash, did)).toBeUndefined();
	}
);

it('does not carry a pending publish into a different tab, owner, replacement login or plain sign-in', () => {
	const hash = () => publishFragment(begin().searchParams, did);
	const other = hash();
	vi.stubGlobal('sessionStorage', tab());
	expect(takePublish(other, did)).toBeUndefined();
	expect(takePublish(hash(), 'did:example:other')).toBeUndefined();
	const previous = hash();
	hash();
	expect(takePublish(previous, did)).toBeUndefined();
	const cancelled = hash();
	cancelPublish();
	expect(takePublish(cancelled, did)).toBeUndefined();
	const replaced = hash();
	expect(publishReturn()).toBe('/login');
	expect(takePublish(replaced, did)).toBeUndefined();
	const used = hash();
	expect(takePublish('', did)).toBeUndefined();
	expect(takePublish(used, did)).toBeUndefined();
});

it('fails closed on expired, unversioned, unreadable or impossible intents', () => {
	vi.useFakeTimers();
	const fragment = publishFragment(begin().searchParams, did);
	vi.advanceTimersByTime(600000);
	expect(takePublish(fragment, did)).toBeUndefined();
	expect(publishReturn('legacy')).toBe('/login');
	expect(publishFragment(new URLSearchParams('publish=bogus'), did)).toBe('');
	const current = publishFragment(begin().searchParams, did);
	vi.stubGlobal('sessionStorage', {
		...sessionStorage,
		removeItem: () => {
			throw Error('unavailable');
		}
	});
	expect(takePublish(current, did)).toBeUndefined();
	expect(publishReturn(revision)).toBe('/login');
});
