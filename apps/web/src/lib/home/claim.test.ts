import { describe, expect, it } from 'vitest';
import { checkAvailability, cleanName } from './claim';

const answer = (status: number, body: unknown = {}) =>
	(async () => new Response(JSON.stringify(body), { status })) as unknown as typeof fetch;

describe('the name typed on the homepage', () => {
	it.each([
		['Flo-Bit', 'flo-bit'],
		['  flo bit ', 'flo-bit'],
		['flo_bit', 'flo-bit'],
		['https://flo-bit.atmo.page/', 'flo-bit'],
		['flo-bit.atmo.page', 'flo-bit'],
		['flo.bit', 'flo.bit']
	])('%s becomes %s', (input, name) => {
		expect(cleanName(input, 'atmo.page')).toBe(name);
	});
});

describe('availability', () => {
	it('is what the API says', async () => {
		expect(await checkAvailability('abc', undefined, answer(200, { available: true }))).toBe(
			'free'
		);
		expect(await checkAvailability('abc', undefined, answer(200, { available: false }))).toBe(
			'taken'
		);
	});
	it('is unknown when the API will not say (signed out, not configured)', async () => {
		expect(await checkAvailability('abc', undefined, answer(401))).toBe('unknown');
		expect(await checkAvailability('abc', undefined, answer(503))).toBe('unknown');
	});
	it('is unknown when the request fails', async () => {
		const failing = (async () => {
			throw new Error('offline');
		}) as unknown as typeof fetch;
		expect(await checkAvailability('abc', undefined, failing)).toBe('unknown');
	});
	it('is mocked while the API does not exist', async () => {
		expect(await checkAvailability('abc', undefined, answer(404))).toBe('free');
		expect(await checkAvailability('jonas', undefined, answer(404))).toBe('taken');
	});
});
