import { describe, expect, it } from 'vitest';
import { TILES, migrate } from '@blento/legacy-migrate';
import { copyRefusalFor } from '@atmo-dev/kit/page-editor/core';
import type { AnyNode } from '#lib/page/bridge/item.ts';
import { COPY_LIMIT, prepareCopy } from './blob.ts';
import { isSafeSvg, isSafeUri, pageIssues, siteIssues } from '@atmo-dev/kit/page';
import { atmoWriteRefusal } from './guard.ts';

const SITE = 'page.atmo.site';
const PAGE = 'page.atmo.page';
const did = 'did:plc:alice';
const text = (value: string) => new TextEncoder().encode(value);
const PNG = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1, 2, 3]);
const MP4 = new Uint8Array([0, 0, 0, 24, 0x66, 0x74, 0x79, 0x70, 0x69, 0x73, 0x6f, 0x6d, 9, 9]);
const SVG = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1 1"><path d="M0 0h1v1z"/></svg>';
const HOSTILE_SVG =
	'<svg xmlns="http://www.w3.org/2000/svg" onload="alert(1)"><script>1</script></svg>';

function site() {
	const doc = migrate({
		did,
		cards: [
			{
				uri: `at://${did}/app.blento.card/3text`,
				value: {
					cardType: 'text',
					cardData: { text: 'Hello' },
					version: 2,
					page: 'blento.self',
					x: 0,
					y: 0,
					w: 2,
					h: 2,
					mobileX: 0,
					mobileY: 0,
					mobileW: 4,
					mobileH: 4
				}
			}
		]
	})!;
	const { uri, value } = doc.pages[0];
	return { site: doc.site, page: { rkey: uri.split('/').pop()!, value } };
}

describe('checks', () => {
	it('accepts only safe link schemes', () => {
		for (const uri of [
			'https://a.example/',
			'http://a.example/',
			'mailto:a@b.example',
			'tel:+123'
		]) {
			expect(isSafeUri(uri)).toBe(true);
		}
		for (const uri of [
			'javascript:alert(1)',
			' JaVaScRiPt:alert(1)',
			'java\nscript:alert(1)',
			'data:text/html,x',
			'data:text/vcard,x',
			'vbscript:x',
			'file:///etc/passwd',
			'blob:https://a.example/x',
			'intent://x',
			'at://did:plc:a/page.atmo.page/3k',
			'//host/path',
			'',
			7
		]) {
			expect(isSafeUri(uri), String(uri)).toBe(false);
		}
		expect(isSafeUri('data:text/vcard;charset=utf-8,BEGIN', { vcard: true })).toBe(true);
		expect(isSafeUri('at://did:plc:a/page.atmo.page/3k', { at: true })).toBe(true);
	});

	it('lets a link keep an app link, and nothing more', () => {
		expect(isSafeUri('bitchat://geohash/c23nbgc')).toBe(false);
		expect(isSafeUri('bitchat://geohash/c23nbgc', { app: true })).toBe(true);
		for (const uri of [
			'javascript:alert(1)',
			'JaVaScRiPt:alert(1)',
			' javascript:alert(1)',
			'\tjavascript:alert(1)',
			'java\tscript:alert(1)',
			'javascript%3Aalert(1)',
			'data:text/html,x',
			'vbscript:x',
			'file:///etc/passwd',
			'blob:https://a.example/x',
			// Stored only exactly as `migrate()` keeps it: no whitespace or control characters.
			' bitchat://geohash/c23nbgc',
			'bitchat://geo\nhash'
		]) {
			expect(isSafeUri(uri, { app: true }), uri).toBe(false);
		}
		const page = (uri: string) => ({
			$type: 'page.atmo.page',
			site: `at://${did}/page.atmo.site/self`,
			path: '/',
			sections: [
				{
					id: 'grid',
					kind: 'container',
					layout: { $type: 'page.atmo.layout#flow' },
					children: [{ id: 'a', kind: 'leaf', content: { $type: 'page.atmo.content#link', uri } }]
				}
			]
		});
		expect(pageIssues(page('bitchat://geohash/c23nbgc'), did)).toEqual([]);
		expect(pageIssues(page('JaVaScRiPt:alert(1)'), did)).not.toEqual([]);
	});

	it('accepts drawings and plain SVGs, refuses anything active', () => {
		expect(isSafeSvg(SVG)).toBe(true);
		expect(isSafeSvg('<svg><use href="#a"/><path fill="url(#g)"/></svg>')).toBe(true);
		// Prefixed elements as such are fine (what editors write), as are other namespaces.
		expect(
			isSafeSvg(
				'<svg xmlns="http://www.w3.org/2000/svg" xmlns:svg="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" xmlns:inkscape="http://www.inkscape.org/namespaces/inkscape"><svg:g inkscape:label="a"><svg:use xlink:href="#a"/></svg:g></svg>'
			)
		).toBe(true);
		for (const svg of [
			HOSTILE_SVG,
			'<svg><script>alert(1)</script></svg>',
			'<svg><a href="javascript:alert(1)">x</a></svg>',
			'<svg><a xlink:href="java&#x09;script:alert(1)">x</a></svg>',
			'<svg><image href="https://tracker.example/pixel.png"/></svg>',
			'<svg><foreignObject><iframe src="x"/></foreignObject></svg>',
			'<svg><style>@import url(https://x.example/a.css);</style></svg>',
			'<svg><rect fill="url(https://x.example/a.svg#p)"/></svg>',
			'<svg><set attributeName="href" to="javascript:alert(1)"/></svg>',
			'<svg onclick = "x()"></svg>',
			// Namespace prefixes: these are the same elements.
			'<svg xmlns="http://www.w3.org/2000/svg" xmlns:s="http://www.w3.org/2000/svg"><s:script>alert(1)</s:script></svg>',
			'<svg xmlns="http://www.w3.org/2000/svg" xmlns:h="http://www.w3.org/1999/xhtml"><h:iframe src="x"/></svg>',
			'<svg xmlns:any.pre-fix_1="http://www.w3.org/2000/svg"><any.pre-fix_1:foreignObject/></svg>',
			'<svg xmlns:é="http://www.w3.org/2000/svg"><é:script/></svg>',
			'<svg xmlns:s="http://www.w3.org/2000/svg"><s:animateTransform/></svg>',
			// XHTML under a prefix or as the default, also with the namespace spelled in references.
			'<svg xmlns:h="http://www.w3.org/1999/xhtml"><h:img src="https://tracker.example/p.png"/></svg>',
			"<svg xmlns:h = 'http://www.w3.org/1999/xhtm&#x6c;'><h:body>x</h:body></svg>",
			'<svg><div xmlns="http://www.w3.org/1999/xhtm&#108;">x</div></svg>',
			'<!DOCTYPE svg [<!ENTITY x "y">]><svg>&x;</svg>',
			'<html><body>not svg</body></html>'
		]) {
			expect(isSafeSvg(svg), svg).toBe(false);
		}
	});

	it('re-types a blob by its bytes only', () => {
		expect(prepareCopy(PNG, 'image')).toEqual({ bytes: PNG, mimeType: 'image/png' });
		expect(prepareCopy(text('<html><script>1</script></html>'), 'image')).toEqual({
			refused: 'unsupported'
		});
		expect(prepareCopy(text(HOSTILE_SVG), 'image')).toEqual({ refused: 'unsafe' });
		expect(prepareCopy(PNG, 'video')).toEqual({ refused: 'unsupported' });
		expect(prepareCopy(MP4, 'video')).toEqual({ bytes: MP4, mimeType: 'video/mp4' });
		expect(prepareCopy(new Uint8Array(0), 'image')).toEqual({ refused: 'missing' });
	});

	it('uses the video copy limit and only treats server failures on video copies as skippable', () => {
		expect(COPY_LIMIT.video).toBe(40_000_000);
		expect(copyRefusalFor({ status: 500 }, 'video')).toBe('failed');
		expect(copyRefusalFor({ status: 503 }, 'video')).toBe('failed');
		expect(copyRefusalFor({ status: 401 }, 'video')).toBeNull();
		expect(copyRefusalFor(new TypeError('Failed to fetch'), 'video')).toBeNull();
		expect(copyRefusalFor({ status: 500 }, 'image')).toBeNull();
	});

	it('the server refuses what the browser should never send', () => {
		const doc = site();
		const page = doc.page;
		const ok = { allowed: true, did, collection: PAGE, rkey: page.rkey, record: page.value };
		expect(atmoWriteRefusal(ok)).toBeNull();
		expect(atmoWriteRefusal({ ...ok, allowed: false })).toMatchObject({ status: 403 });
		expect(atmoWriteRefusal({ ...ok, rkey: 'self' })).toMatchObject({ status: 400 });
		expect(
			atmoWriteRefusal({ ...ok, collection: SITE, rkey: 'other', record: doc.site.value })
		).toMatchObject({ status: 400 });
		expect(atmoWriteRefusal({ ...ok, record: { ...page.value, sections: 'nope' } })).toMatchObject({
			status: 400
		});
		expect(atmoWriteRefusal({ ...ok, did: 'did:plc:mallory' })).toMatchObject({ status: 400 });
		expect(
			atmoWriteRefusal({ ...ok, collection: SITE, rkey: 'self', record: doc.site.value })
		).toBeNull();
		expect(pageIssues(page.value, did)).toEqual([]);
		expect(siteIssues(doc.site.value, did)).toEqual([]);
	});

	it('the server refuses placeholder tiles', () => {
		const doc = site();
		const sections = doc.page.value.sections as AnyNode[];
		sections
			.flatMap((section) => section.children ?? [])
			.find((child) => child.id === '3text')!.content = {
			$type: 'page.atmo.content#tile',
			uri: TILES.dino
		};
		const page = doc.page;
		// The format accepts the record; only Blento's `forbiddenRecords` refuses it.
		expect(pageIssues(page.value, did)).toEqual([]);
		expect(
			atmoWriteRefusal({
				allowed: true,
				did,
				collection: PAGE,
				rkey: page.rkey,
				record: page.value
			})
		).toMatchObject({ status: 400, message: expect.stringContaining('must not write') });
	});
});
