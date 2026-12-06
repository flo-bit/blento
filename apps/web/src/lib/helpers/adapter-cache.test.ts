import { describe, expect, it } from 'vitest';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';

// Up to adapter-cloudflare 7 the generated Worker cached responses by URL alone, before hooks
// ran, so a build step stripped that layer. Adapter 9 has no such cache; Blento's hook owns
// rendered-page caching (public-page-cache.ts). Fail if an upgrade brings one back.
describe('adapter URL-only caching guard', () => {
	it('the adapter Worker serves dynamic pages without a cache of its own', async () => {
		const source = await readFile(
			join(process.cwd(), 'node_modules/@sveltejs/adapter-cloudflare/files/worker.js'),
			'utf8'
		);
		expect(source).toContain('server.respond(req');
		expect(source).not.toMatch(/\bcaches\b/);
		expect(source).not.toMatch(/cache\.(match|put)\(/);
	});
});
