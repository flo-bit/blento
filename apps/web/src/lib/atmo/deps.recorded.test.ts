/**
 * Render dependencies of real sites, replayed from recorded responses (no network). The sites are
 * read without an index (the PDS path), so `site/self` is a single-record read.
 *
 * Record again: `RECORD=1 pnpm exec vitest run src/lib/atmo/deps.recorded.test.ts` (live network,
 * public data only). It rewrites `test/recordings/deps/*.json`.
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import type { Did } from '@atcute/lexicons';
import type { RecordedDep } from '@blento/sources';

const { loadView } = await import('./view.server.ts');
const { clearDidDocuments } = await import('#lib/atproto/did-documents.ts');

const RECORD = process.env.RECORD === '1';
const dir = new URL('../../test/recordings/deps/', import.meta.url);

interface Recording {
	at: string;
	responses: { url: string; status: number; body: string }[];
}

const SITES: Record<string, Did> = {
	'jyc.dev': 'did:plc:dacfxuonkf2qtqft22sc23tu',
	'test1234321.eurosky.social': 'did:plc:y57igqldvutzs7gpmmrrqbw7',
	'seblangen.eurosky.social': 'did:plc:r5sniljhip4iky5hcupe4jpw',
	'atproto.boston': 'did:plc:pqerwmnouevyltxyoayhholf',
	'flo-bit.dev': 'did:plc:257wekqxg4hyapkq6k47igmp'
};

const real = globalThis.fetch;
const urlOf = (input: RequestInfo | URL) => (input instanceof Request ? input.url : String(input));

async function render(handle: string) {
	const did = SITES[handle];
	const file = new URL(`${handle}.json`, dir);
	clearDidDocuments();
	let recording: Recording;
	if (RECORD) {
		// Whole seconds: the replay sets the same clock.
		recording = { at: new Date(Math.floor(Date.now() / 1000) * 1000).toISOString(), responses: [] };
		vi.stubGlobal('fetch', async (input: RequestInfo | URL, init?: RequestInit) => {
			const response = await real(input, init);
			const body = await response.text();
			recording.responses.push({ url: urlOf(input), status: response.status, body });
			return new Response(body, { status: response.status, headers: response.headers });
		});
	} else {
		recording = JSON.parse(readFileSync(file, 'utf8'));
		vi.stubGlobal('fetch', async (input: RequestInfo | URL) => {
			const hit = recording.responses.find((entry) => entry.url === urlOf(input));
			if (!hit) throw new TypeError(`not recorded: ${urlOf(input)}`);
			return new Response(hit.body, {
				status: hit.status,
				headers: { 'content-type': 'application/json' }
			});
		});
	}
	// The clock stands still at the recording's time, so `nextDue` is exact.
	vi.useFakeTimers({ toFake: ['Date'] });
	vi.setSystemTime(new Date(recording.at));
	const result = await loadView({ did, path: '/', base: `/p/${handle}` });
	if (RECORD) {
		if (!existsSync(dir)) mkdirSync(dir, { recursive: true });
		writeFileSync(file, JSON.stringify(recording));
	}
	return { did, at: recording.at, render: result.render! };
}

const short = (deps: RecordedDep[], did: string) =>
	deps.map(({ dep, status }) => {
		const text =
			dep.kind === 'records'
				? `records ${dep.did === did ? 'self' : dep.did} ${dep.collection}${dep.rkey ? ` ${dep.rkey}` : ''}`
				: dep.kind === 'backlinks'
					? `backlinks ${dep.subject} ${dep.source}`
					: dep.kind === 'external'
						? `external ${dep.origin} ${dep.method}`
						: `clock ${dep.at}`;
		return status === 'ok' ? text : `${text} !`;
	});

afterEach(() => {
	vi.useRealTimers();
	vi.unstubAllGlobals();
});

describe.each(Object.keys(SITES))('%s', (handle) => {
	it('records the expected dependencies', { timeout: 120_000 }, async () => {
		const { did, at, render: result } = await render(handle);
		expect({
			deps: short(result.deps, did),
			nextDueIn: `${((result.nextDue.getTime() - Date.parse(at)) / 3_600_000).toFixed(2)} h`
		}).toMatchSnapshot();
		// The site's own records are always there.
		const own = short(result.deps, did);
		expect(own).toContain('records self #identity');
		expect(own).toContain('records self app.bsky.actor.profile self');
		expect(own.some((line) => line.startsWith('records self page.atmo.site'))).toBe(true);
	});
});
