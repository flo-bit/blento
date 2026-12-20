import { afterEach, expect, it, vi } from 'vitest';
import { publicWebsite, publishedHref } from './website.ts';
import { publishedImage } from './story.ts';

vi.mock('$app/env/public', () => ({
	PUBLIC_DOMAIN: 'https://atmo.page',
	PUBLIC_SUBDOMAINS: 'true',
	PUBLIC_SUBDOMAIN_ROOT: 'atmo.page'
}));
vi.mock('#lib/atproto/settings.ts', () => ({ CDN_URL: 'https://cdn.bsky.app' }));
const origin = 'https://atmo.page';
const did = 'did:example:owner';
const actor = 'noor.example.org';
afterEach(() => vi.unstubAllGlobals());

it('accepts public website addresses but not drafts, query strings, unsafe paths or editor routes', () => {
	for (const url of [
		`${origin}/${actor}`,
		`${origin}/p/${did}/projects/a`,
		'https://noor.atmo.page/',
		'https://studio.example.org/work'
	])
		expect(publicWebsite(url)).toBe(true);
	for (const url of [
		'/edit/try',
		'blob:https://atmo.page/draft',
		'javascript:alert(1)',
		'https://localhost/draft',
		'https://x:pw@studio.example.org',
		`${origin}/edit/try`,
		`${origin}/${actor}/edit`,
		`${origin}/p/${actor}/%2fother`,
		`${origin}/p/${actor}?secret=token`,
		`${origin}/p/${actor}#draft`
	])
		expect(publicWebsite(url)).toBe(false);
});

it('shares a verified domain or the app path, never a draft address or a different session', async () => {
	vi.stubGlobal('location', { origin });
	const request = vi
		.fn()
		.mockResolvedValueOnce(Response.json('https://studio.example.org/'))
		.mockResolvedValueOnce(Response.json(null))
		.mockRejectedValueOnce(new Error('offline'))
		.mockResolvedValueOnce(new Response(null, { status: 403 }));
	vi.stubGlobal('fetch', request);
	const share = (path: string) =>
		publishedHref(did, actor, path, 'https://unverified.example.org/draft?secret=token');
	expect(await share('//other.example.org')).toBeUndefined();
	expect(await share('/work?secret=token')).toBeUndefined();
	expect(request).not.toHaveBeenCalled();
	expect(await share('/work')).toBe('https://studio.example.org/work');
	expect(request.mock.calls[0][0].href).toBe(
		`${origin}/api/share-address?host=unverified.example.org`
	);
	expect(await share('/')).toBe(`${origin}/${actor}`);
	expect(await share('/work')).toBe(`${origin}/p/${actor}/work`);
	expect(await share('/')).toBeUndefined();
});

it('only loads the published card or a known full-size CDN blob for this DID', () => {
	const article = `${origin}/${did}/og.jpg?p=%2Fwork&v=123`;
	const uploaded = `https://cdn.bsky.app/img/feed_fullsize/plain/${did}/b${'a'.repeat(58)}@jpeg`;
	expect(publishedImage({ did }, origin)).toBe(`${origin}/${did}/og.jpg`);
	for (const image of [article, uploaded])
		expect(publishedImage({ did, image }, origin)).toBe(image);
	for (const image of [
		article.replace(did, 'did:example:other'),
		uploaded.replace(did, 'did:example:other'),
		uploaded.replace('cdn.bsky.app', 'untrusted.example.org'),
		'blob:https://atmo.page/draft',
		`${origin}/api/image-proxy?src=draft`,
		'data:image/png;base64,abc'
	])
		expect(publishedImage({ did, image }, origin)).toBeUndefined();
});
