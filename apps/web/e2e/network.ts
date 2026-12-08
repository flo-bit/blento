import { expect, type Page } from '@playwright/test';

export const BLENTO = `http://127.0.0.1:${process.env.E2E_PORT || '5187'}`;

// Refuse arbitrary endpoints: these helpers create accounts and write records.
const pds = new URL(process.env.E2E_PDS || 'https://invalid.invalid');
if (
	pds.protocol !== 'https:' ||
	pds.hostname !== 'main.blentoe2e.local.snowglobe.at' ||
	pds.port ||
	pds.username ||
	pds.password ||
	pds.pathname !== '/' ||
	pds.search ||
	pds.hash
) {
	throw new Error('E2E_PDS must be Blento’s isolated Snowglobe PDS. Run pnpm test:e2e.');
}
export const PDS = pds.origin;

export interface Person {
	did: string;
	handle: string;
	password: string;
	token: string;
}
export interface RepoRecord {
	uri: string;
	value: Record<string, unknown>;
}

async function xrpc<T>(
	nsid: string,
	{ params, body, token }: { params?: Record<string, string>; body?: unknown; token?: string } = {}
): Promise<T> {
	const url = new URL(`/xrpc/${nsid}`, PDS);
	for (const [key, value] of Object.entries(params ?? {})) url.searchParams.set(key, value);
	const response = await fetch(url, {
		method: body ? 'POST' : 'GET',
		headers: {
			...(body ? { 'content-type': 'application/json' } : {}),
			...(token ? { authorization: `Bearer ${token}` } : {})
		},
		body: body ? JSON.stringify(body) : undefined,
		signal: AbortSignal.timeout(15_000)
	});
	if (!response.ok) throw new Error(`${nsid}: ${response.status} ${await response.text()}`);
	return response.json() as Promise<T>;
}

export async function createPerson(): Promise<Person> {
	const name = `test${crypto.randomUUID().replaceAll('-', '').slice(0, 12)}`;
	const { availableUserDomains } = await xrpc<{ availableUserDomains: string[] }>(
		'com.atproto.server.describeServer'
	);
	const handle = `${name}${availableUserDomains[0]}`;
	const password = crypto.randomUUID();
	const { did, accessJwt } = await xrpc<{ did: string; accessJwt: string }>(
		'com.atproto.server.createAccount',
		{ body: { handle, email: `${name}@example.com`, password } }
	);
	return { did, handle, password, token: accessJwt };
}

export async function putRecord(person: Person, collection: string, rkey: string, record: object) {
	return xrpc('com.atproto.repo.putRecord', {
		body: { repo: person.did, collection, rkey, record: { $type: collection, ...record } },
		token: person.token
	});
}

export async function records(person: Person, collection: string) {
	return (
		await xrpc<{ records: RepoRecord[] }>('com.atproto.repo.listRecords', {
			params: { repo: person.did, collection, limit: '100' }
		})
	).records;
}

export async function seedPage(person: Person) {
	await putRecord(person, 'app.blento.page', 'blento.self', {
		name: 'Browser test',
		description: 'Disposable local profile',
		preferences: { hideProfileSection: true }
	});
	await putRecord(person, 'app.blento.card', 'browser-text', {
		cardType: 'text',
		cardData: { text: 'Original browser text' },
		page: 'blento.self',
		version: 2,
		x: 0,
		y: 0,
		w: 4,
		h: 2,
		mobileX: 0,
		mobileY: 0,
		mobileW: 8,
		mobileH: 2
	});
}

/** Full OAuth: real PDS password + consent; no injected app session or auth bypass. */
export async function signIn(page: Page, person: Person) {
	// Wait for the client-only login handler to hydrate before submitting the SSR form.
	await page.goto('/login', { waitUntil: 'networkidle' });
	await page.getByPlaceholder('Handle').fill(person.handle);
	await page.getByRole('button', { name: 'Log in', exact: true }).click();
	await page.waitForURL((url) => url.origin === PDS);
	await page.locator('input[name=password]').fill(person.password);
	await page.locator('button[type=submit]').last().click();
	await page.getByRole('button', { name: /^authorize$/i }).click();
	await page.waitForURL((url) => url.origin === BLENTO && url.pathname.endsWith('/edit'));
	// The editor, or on an account with nothing stored, the question what its first page is.
	await expect(
		page
			.getByRole('button', { name: 'Save', exact: true })
			.or(page.locator('[data-atmo-first-page]'))
	).toBeVisible();
}

// ---------------------------------------------------------------------------------------------
// The page.atmo editor tests (atmo.spec.ts)

/**
 * A fixture account on the page.atmo allowlist (snowglobe.yml), signed in at the test PDS:
 * `atmoeditor` for atmo.spec.ts, `atmokinds` for kinds.spec.ts.
 */
export async function atmoPerson(which: 'ATMO' | 'KINDS' = 'ATMO'): Promise<Person> {
	const handle = process.env[`E2E_${which}_HANDLE`];
	const password = process.env[`E2E_${which}_PASSWORD`];
	if (!handle || !password) {
		throw new Error(`E2E_${which}_HANDLE/PASSWORD missing. Run pnpm test:e2e.`);
	}
	const { did, accessJwt } = await xrpc<{ did: string; accessJwt: string }>(
		'com.atproto.server.createSession',
		{ body: { identifier: handle, password } }
	);
	return { did, handle, password, token: accessJwt };
}

export async function getRecord(person: Person, collection: string, rkey: string) {
	return xrpc<{ uri: string; cid: string; value: Record<string, unknown> }>(
		'com.atproto.repo.getRecord',
		{ params: { repo: person.did, collection, rkey } }
	).catch(() => undefined);
}

/** Removes every record of these collections: the fixture account starts each test empty. */
export async function clearRecords(person: Person, collections: string[]) {
	for (const collection of collections) {
		for (const record of await records(person, collection)) {
			await xrpc('com.atproto.repo.deleteRecord', {
				body: { repo: person.did, collection, rkey: record.uri.split('/').pop() },
				token: person.token
			});
		}
	}
}

export interface BlobRef {
	$type: 'blob';
	ref: { $link: string };
	mimeType: string;
	size: number;
}

export async function uploadBlob(person: Person, bytes: Uint8Array, mimeType: string) {
	const response = await fetch(new URL('/xrpc/com.atproto.repo.uploadBlob', PDS), {
		method: 'POST',
		headers: { 'content-type': mimeType, authorization: `Bearer ${person.token}` },
		body: bytes as Uint8Array<ArrayBuffer>,
		signal: AbortSignal.timeout(15_000)
	});
	if (!response.ok) throw new Error(`uploadBlob: ${response.status} ${await response.text()}`);
	return ((await response.json()) as { blob: BlobRef }).blob;
}

/** How the PDS serves a blob: its type and bytes. */
export async function getBlob(person: Person, cid: string) {
	const url = new URL('/xrpc/com.atproto.sync.getBlob', PDS);
	url.searchParams.set('did', person.did);
	url.searchParams.set('cid', cid);
	const response = await fetch(url, { signal: AbortSignal.timeout(15_000) });
	return {
		status: response.status,
		type: response.headers.get('content-type')?.split(';')[0],
		csp: response.headers.get('content-security-policy'),
		text: await response.text()
	};
}
