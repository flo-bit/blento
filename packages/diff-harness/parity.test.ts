import { describe, expect, it } from 'vitest';
import type { ContentItem, ContentSnapshot, VisualSnapshot } from './capture.ts';
import { compareContent, normalizeUrl } from './content-compare.ts';
import { loadAccepted, siteRecords, type AcceptedChange } from './rules.ts';
import { compareVisual } from './visual-compare.ts';
import { readFileSync, writeFileSync, mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';

const item = (id: string, extra: Partial<ContentItem> = {}): ContentItem => ({
	id,
	group: 0,
	at: [0, 0],
	text: `card ${id}`,
	links: [],
	images: [],
	embeds: [],
	items: 0,
	...extra
});
const content = (items: ContentItem[], extra: Partial<ContentSnapshot> = {}): ContentSnapshot => ({
	status: 200,
	url: '',
	title: 'Site',
	empty: false,
	items,
	profile: { text: 'Name', links: [], images: [] },
	chrome: [],
	footer: [],
	...extra
});
const release = {
	view: 'desktop-light',
	oldOrigin: 'https://atmo.page',
	newOrigin: 'http://127.0.0.1:8840',
	legacy: false
};

describe('normalizeUrl', () => {
	it('reduces CDN and getBlob images to the blob CID', () => {
		const cid = 'bafkreiggq3ayrxbvmjlq7mpyzkw4vw4d7p7lwr7zxjilcphr3s3zhi45rq';
		expect(
			normalizeUrl(
				`https://cdn.bsky.app/img/feed_thumbnail/plain/did:plc:x/${cid}@webp`,
				'https://a.b'
			)
		).toBe(`blob:${cid}`);
		expect(
			normalizeUrl(
				`https://pds.example/xrpc/com.atproto.sync.getBlob?did=did:plc:x&cid=${cid}`,
				'https://a.b'
			)
		).toBe(`blob:${cid}`);
	});
	it('treats http and https as the same', () => {
		expect(normalizeUrl('http://www.pixiv.net/favicon.ico', 'https://a.b')).toBe(
			normalizeUrl('https://www.pixiv.net/favicon.ico', 'https://a.b')
		);
	});
	it('treats links to the site itself as the same on both origins', () => {
		expect(normalizeUrl('https://blento.app/jyc.dev', 'https://blento.app')).toBe(
			normalizeUrl('https://atmo.page/p/jyc.dev', 'https://atmo.page')
		);
		expect(normalizeUrl('http://127.0.0.1:8840/imprint', 'http://127.0.0.1:8840')).toBe(
			normalizeUrl('https://atmo.page/imprint', 'https://atmo.page')
		);
	});
});

describe('content verdict', () => {
	it('passes when only the look changed', () => {
		const a = content([item('a', { at: [0, 0] }), item('b', { at: [10, 0] })]);
		const b = content([item('a', { at: [50, 300] }), item('b', { at: [90, 0] })]);
		expect(compareContent(a, b, release)).toEqual([]);
	});
	it('flags a lost card, link, image and list item', () => {
		const a = content([
			item('a', { links: ['https://x.org/1'], images: ['https://img/1.png'], items: 3 }),
			item('b')
		]);
		const b = content([item('a', { items: 2 })]);
		const found = compareContent(a, b, release).map((finding) => finding.what);
		expect(found).toEqual([
			'links missing in new: https://x.org/1',
			'images missing in new: https://img/1.png',
			'list items 3 → 2',
			'missing in new ("card b")'
		]);
	});
	it('flags a change of order and of grouping', () => {
		const a = content([item('a'), item('b'), item('c', { group: 1 })]);
		const b = content([item('b'), item('a'), item('c', { group: 0 })]);
		const found = compareContent(a, b, release);
		expect(found.some((finding) => finding.what.startsWith('order'))).toBe(true);
		expect(found.some((finding) => finding.what.startsWith('grouping'))).toBe(true);
		expect(found.every((finding) => finding.kind === 'regression')).toBe(true);
	});
	it('applies decided differences only against blento.app', () => {
		const records = siteRecords(
			{
				cards: [
					{ rkey: 's', cid: 'c', value: { id: 's', cardType: 'secretImage', cardData: {} } },
					{ rkey: 'l', cid: 'c', value: { id: 'l', cardType: 'lastfmTopTracks', cardData: {} } }
				],
				sections: []
			},
			undefined
		);
		const a = content([item('s'), item('l', { text: 'Top tracks 1 2 3' })]);
		const b = content([item('l', { text: 'last.fm', links: ['https://last.fm/user/x'] })]);
		const legacy = compareContent(a, b, {
			...release,
			oldOrigin: 'https://blento.app',
			records,
			legacy: true
		});
		expect(legacy.map((finding) => finding.kind)).toEqual(['expected', 'expected', 'expected']);
		const same = compareContent(a, b, { ...release, records });
		expect(same.every((finding) => finding.kind === 'regression')).toBe(true);
	});
});

const visual = (
	cards: VisualSnapshot['cards'],
	extra: Partial<VisualSnapshot> = {}
): VisualSnapshot => ({
	status: 200,
	title: 'Site',
	height: 1000,
	empty: false,
	cards,
	profile: [],
	htmlClass: '',
	body: 'body|1440x1000',
	errors: [],
	...extra
});
const line = (radius: string) =>
	[
		'div',
		'100x100',
		'block',
		'static',
		'rgb(0, 0, 0)',
		'rgba(0, 0, 0, 0)',
		'Inter',
		'16px',
		'400',
		'24px',
		'start',
		radius,
		'0px',
		'rgb(0, 0, 0)',
		'none',
		'1',
		'0px',
		'0px',
		'visible',
		'fill',
		'none'
	].join('|');

describe('visual verdict and accepted changes', () => {
	const before = visual({ a: { rect: [0, 0, 100, 100], text: 'x', elements: [line('24px')] } });
	const after = visual({ a: { rect: [0, 0, 100, 100], text: 'x', elements: [line('12px')] } });
	const rule: AcceptedChange = {
		id: 'radius',
		pr: 1,
		why: 'smaller corners',
		cardTypes: ['link'],
		properties: ['border-radius'],
		sites: '*'
	};
	const records = siteRecords(
		{
			cards: [{ rkey: 'a', cid: 'c', value: { id: 'a', cardType: 'link', cardData: {} } }],
			sections: []
		},
		undefined
	);
	it('a style change is a regression without a rule', () => {
		const found = compareVisual(before, after, { view: 'v', records, legacy: false, rules: [] });
		expect(found.map((finding) => finding.kind)).toEqual(['regression']);
	});
	it('a rule for the card type and property accepts it', () => {
		const found = compareVisual(before, after, {
			view: 'v',
			records,
			legacy: false,
			rules: [rule]
		});
		expect(found.map((finding) => finding.kind)).toEqual(['accepted']);
	});
	it('a rule for another property does not', () => {
		const found = compareVisual(before, after, {
			view: 'v',
			records,
			legacy: false,
			rules: [{ ...rule, properties: ['color'] }]
		});
		expect(found.map((finding) => finding.kind)).toEqual(['regression']);
	});
	it('a selector rule accepts only the marked elements', () => {
		const marked = { ...rule, cardTypes: undefined, selector: '.x' };
		const withMarks = (snapshot: VisualSnapshot) =>
			visual({ a: { ...snapshot.cards.a, marks: { 0: ['radius'] } } });
		expect(
			compareVisual(withMarks(before), withMarks(after), {
				view: 'v',
				records,
				legacy: false,
				rules: [marked]
			}).map((finding) => finding.kind)
		).toEqual(['accepted']);
		expect(
			compareVisual(before, after, { view: 'v', records, legacy: false, rules: [marked] }).map(
				(finding) => finding.kind
			)
		).toEqual(['regression']);
	});
});

describe('accepted-changes file', () => {
	it('the committed file and the example are valid', () => {
		for (const name of ['accepted-changes.json', 'accepted-changes.example.json'])
			expect(() => loadAccepted(new URL(`./${name}`, import.meta.url).pathname)).not.toThrow();
	});
	it('rejects a rule without a PR or with an unknown property', () => {
		const dir = mkdtempSync(`${tmpdir()}/accepted-`);
		const example = JSON.parse(
			readFileSync(new URL('./accepted-changes.example.json', import.meta.url), 'utf8')
		);
		const bad = (change: object) => {
			writeFileSync(
				`${dir}/f.json`,
				JSON.stringify({ changes: [{ ...example.changes[0], ...change }] })
			);
			return () => loadAccepted(`${dir}/f.json`);
		};
		expect(bad({ pr: undefined })).toThrow(/pr/);
		expect(bad({ properties: ['colour'] })).toThrow(/unknown property/);
	});
});
