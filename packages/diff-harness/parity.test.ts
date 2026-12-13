import { describe, expect, it } from 'vitest';
import type { ContentItem, ContentSnapshot, VisualSnapshot } from './capture.ts';
import { compareContent, normalizeUrl } from './content-compare.ts';
import { blameIndex, loadAccepted, siteRecords, type AcceptedChange } from './rules.ts';
import { comparePixels, compareVisual } from './visual-compare.ts';
import { PNG } from 'pngjs';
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
	it('a link by DID, by the old handle or by the new handle is the same link', () => {
		const identity = { did: 'did:plc:abc', handle: 'old.example', aliases: ['new.example'] };
		const at = (url: string, origin: string) => normalizeUrl(url, origin, identity);
		expect(at('https://blento.app/old.example', 'https://blento.app')).toBe(
			at('https://atmo.page/p/new.example', 'https://atmo.page')
		);
		expect(at('https://atmo.page/p/did:plc:abc', 'https://atmo.page')).toBe(
			at('https://blento.app/new.example', 'https://blento.app')
		);
		expect(at('https://bsky.app/profile/did:plc:abc', 'https://a.b')).toBe(
			at('https://bsky.app/profile/old.example', 'https://a.b')
		);
		expect(at('https://atmo.page/p/other.example', 'https://atmo.page')).not.toBe(
			at('https://atmo.page/p/new.example', 'https://atmo.page')
		);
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
	it('recognizes the new footer credit without overlooking missing or redirected links', () => {
		const withCredit = (...links: string[]) => content([], { footer: [{ text: '', links }] });
		const old = withCredit('https://blento.app/');
		expect(compareContent(old, withCredit('https://atmo.page/'), release)).toEqual([]);
		for (const other of [withCredit(), withCredit('https://atmo.page/other')]) {
			expect(compareContent(old, other, release).map((finding) => finding.what)).toContain(
				'footer links missing in new: site:/'
			);
		}
	});
	it('counts each navigation target once: a duplicate link is no loss, a lost target is', () => {
		const home = 'https://atmo.page/p/alice.test';
		const about = 'https://atmo.page/p/alice.test/about';
		const a = content([], { chrome: [home, home, about] });
		const ownHome = 'http://127.0.0.1:8840/p/alice.test';
		const ownAbout = 'http://127.0.0.1:8840/p/alice.test/about';
		expect(compareContent(a, content([], { chrome: [ownHome, ownAbout] }), release)).toEqual([]);
		const found = compareContent(a, content([], { chrome: [ownHome] }), release);
		expect(found.map((finding) => [finding.kind, finding.what])).toEqual([
			['regression', 'navigation links missing in new: site:/alice.test/about']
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
	it('recognizes the exact image link alt fallback, not a lost caption or a changed label', () => {
		const records = siteRecords(
			{
				cards: [
					{
						rkey: 'x',
						cid: 'c',
						value: {
							id: 'x',
							cardType: 'image',
							cardData: { alt: 'Ticket desk', href: 'https://example.org' }
						}
					}
				],
				sections: []
			},
			undefined
		);
		const label = (text: string) => content([item('x', { text })]);
		const result = (next: string) =>
			compareContent(label('Learn more Concert'), label(next), { ...release, records })[0].kind;
		expect(result('Ticket desk Concert')).toBe('expected');
		expect(result('Ticket desk')).toBe('regression');
		expect(result('Tickets Concert')).toBe('regression');
	});
	it('recognizes native clocks on the home page without borrowing clock IDs from other pages', () => {
		const clock = (id: string) => ({
			id,
			content: { $type: 'page.atmo.card#clock', timezone: 'Europe/Berlin' }
		});
		const page = (rkey: string) => ({
			rkey,
			cid: rkey,
			value: { $type: 'page.atmo.page', sections: [{ children: [clock(rkey)] }] }
		});
		const records = siteRecords(
			{
				cards: [],
				sections: [],
				atmo: [
					{
						rkey: 'self',
						cid: 's',
						value: { $type: 'page.atmo.site', home: 'at://did:plc:a/page.atmo.page/home' }
					},
					page('other'),
					page('home')
				]
			},
			undefined
		);
		const a = content([item('home', { text: 'Berlin 10:00:00' }), item('other')]);
		const stripped = content([item('home', { text: '10:01:00' }), item('other')]);
		expect(compareContent(a, stripped, { ...release, records })[0].kind).toBe('regression');
		const old = content([item('home', { text: ': : GMT+1' }), item('other')]);
		expect(compareContent(old, a, { ...release, records })[0].kind).toBe('live');
		const b = content([
			item('home', { text: 'Berlin 10:01:00' }),
			item('other', { text: 'changed' })
		]);
		expect(compareContent(a, b, { ...release, records }).map((f) => f.kind)).toEqual([
			'live',
			'regression'
		]);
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
	it('only the 8px vertical margin moves outside the link frame', () => {
		const size = (next: string) =>
			compareVisual(
				before,
				visual({ a: { ...before.cards.a, elements: [line('24px').replace('100x100', next)] } }),
				{
					view: 'v',
					records,
					legacy: false,
					rules: [{ ...rule, id: 'link-photo-frame', properties: ['size'] }]
				}
			)[0].kind;
		expect(size('100x92')).toBe('accepted');
		expect(size('99x92')).toBe('regression');
		expect(size('100x91')).toBe('regression');
	});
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
		expect(bad({ properties: ['*'], sites: '*' })).toThrow(/narrow/);
	});
});

describe('live cards may change values, not lose their content (review B1)', () => {
	const records = siteRecords(
		{
			cards: [
				['g', 'guestbook'],
				['f', 'friends'],
				['c', 'githubContributors'],
				['m', 'gif'],
				['s', 'statusphere']
			].map(([id, cardType]) => ({
				rkey: id,
				cid: 'c',
				// A status with an emoji: without one, blento.app → atmo.page is a decided change.
				value: { id, cardType, cardData: cardType === 'statusphere' ? { emoji: '😀' } : {} }
			})),
			sections: []
		},
		undefined
	);
	const urls = (prefix: string, n: number) =>
		Array.from({ length: n }, (_, i) => `https://${prefix}.example/${i}`);
	const cases: [string, Partial<ContentItem>, Partial<ContentItem>][] = [
		[
			'guestbook: every link and image dropped',
			{ links: urls('bsky', 4), images: urls('avatar', 4) },
			{}
		],
		['friends: every friend dropped', { links: urls('friend', 23), images: urls('pfp', 23) }, {}],
		[
			'githubContributors: 324 → 30',
			{ links: urls('gh', 324), images: urls('ghav', 324) },
			{ links: urls('gh', 30), images: urls('ghav', 30) }
		],
		['gif: the video embed dropped', { embeds: ['https://media.giphy.com/x.mp4'] }, {}],
		['statusphere: the emoji image dropped', { images: ['https://fonts.example/1f600.webp'] }, {}]
	];
	const ids = ['g', 'f', 'c', 'm', 's'];
	cases.forEach(([name, old, now], index) => {
		it(`${name} fails the content verdict`, () => {
			const id = ids[index];
			for (const options of [
				{ ...release, records },
				{ ...release, oldOrigin: 'https://blento.app', records, legacy: true }
			]) {
				const found = compareContent(
					content([item(id, { text: 'same', ...old })]),
					content([item(id, { text: 'same', ...now })]),
					options
				);
				expect(found.some((finding) => finding.kind === 'regression')).toBe(true);
			}
		});
	});
	it('the same cover art requested but not delivered by its host stays live', () => {
		const art = urls('coverart', 13);
		const found = compareContent(
			content([item('c', { images: art })]),
			content([item('c', { images: [] })], { failedImages: art }),
			{ ...release, records }
		);
		expect(found.map((finding) => finding.kind)).toEqual(['live']);
	});
	it('a live card with other values of the same size stays live', () => {
		const found = compareContent(
			content([item('c', { links: urls('a', 10) })]),
			content([item('c', { links: urls('b', 10) })]),
			{ ...release, records }
		);
		expect(found.length).toBeGreaterThan(0);
		expect(found.every((finding) => finding.kind === 'live')).toBe(true);
	});
});

describe('accepted rules explain only what they matched (review B2)', () => {
	const records = siteRecords(
		{
			cards: [
				{ rkey: 'a', cid: 'c', value: { id: 'a', cardType: 'link', cardData: {} } },
				{ rkey: 'b', cid: 'c', value: { id: 'b', cardType: 'image', cardData: {} } }
			],
			sections: []
		},
		undefined
	);
	const footer: AcceptedChange = {
		id: 'footer',
		pr: 402,
		why: 'footer',
		selector: "div:has(> div > a[href$='/imprint'])",
		properties: ['presence', 'size', 'padding-top', 'pixels', 'height'],
		sites: '*'
	};
	const card = (y: number) => ({ rect: [0, y, 100, 100], text: 'x', elements: [line('8px')] });
	const before = visual({ a: card(0), b: card(200) }, { height: 1000 });
	const moved = visual({ a: card(0), b: card(700) }, { height: 1500 });
	const kinds = (rules: AcceptedChange[], after = moved, base = before) =>
		compareVisual(base, after, { view: 'v', records, legacy: false, rules }).map(
			(finding) => finding.kind
		);
	it('a rule whose selector matched nothing accepts no move and no page height', () => {
		expect(kinds([footer])).toEqual(['regression', 'regression']);
	});
	it('a rect rule for link cards does not accept an image card moving', () => {
		const rule = { ...footer, selector: undefined, cardTypes: ['link'], properties: ['rect'] };
		expect(kinds([rule])).toEqual(['regression', 'regression']);
	});
	it('an unrelated move above the matched element stays a regression', () => {
		// The footer is at the bottom (y 900); card b moves at y 200.
		const marks = { pageMarks: ['footer'], markRects: { footer: [[0, 900, 100, 50]] } };
		expect(
			kinds([footer], { ...moved, ...marks }, { ...before, ...marks }).filter(
				(kind) => kind === 'regression'
			).length
		).toBeGreaterThan(0);
	});
	it('a card below the matched element that moved is accepted', () => {
		const marks = { pageMarks: ['footer'], markRects: { footer: [[0, 100, 100, 50]] } };
		expect(kinds([footer], { ...moved, ...marks }, { ...before, ...marks })).toEqual([
			'accepted',
			'accepted'
		]);
	});
	it("a rule's height does not explain another card's pixels", () => {
		const marks = { pageMarks: ['footer'], markRects: { footer: [[0, 900, 100, 50]] } };
		const b1 = visual({ a: card(0), b: card(200) }, { height: 1000, ...marks });
		const a1 = visual({ a: card(0), b: card(200) }, { height: 1050, ...marks });
		const options = { view: 'v', records, legacy: false, rules: [footer] };
		const dom = compareVisual(b1, a1, options);
		const shot = (fill: number) => {
			const png = new PNG({ width: 100, height: 1000 });
			png.data.fill(255);
			for (let y = 0; y < 100; y++)
				for (let x = 0; x < 100; x++) {
					const at = (y * 100 + x) * 4;
					png.data[at] = png.data[at + 1] = png.data[at + 2] = fill;
				}
			return PNG.sync.write(png);
		};
		const pixels = comparePixels(shot(255), shot(0), b1, a1, options, dom);
		expect(pixels.findings.find((finding) => finding.card === 'a')?.kind).toBe('regression');
	});
});

describe('follow-ups', () => {
	it('a change past the first 4,000 characters fails through the text hash', () => {
		const a = content([item('a', { text: 'x', textLength: 9000, textHash: 'aaa' })]);
		const b = content([item('a', { text: 'x', textLength: 9000, textHash: 'bbb' })]);
		expect(compareContent(a, b, release).map((finding) => finding.kind)).toEqual(['regression']);
	});
	it('index lag blames only the stale card and what is below it', () => {
		const records = siteRecords(
			{
				cards: ['a', 'b', 'c'].map((id) => ({
					rkey: id,
					cid: 'old',
					value: { id, cardType: 'text', cardData: {} }
				})),
				sections: []
			},
			{
				cards: ['a', 'b', 'c'].map((id) => ({
					rkey: id,
					cid: id === 'b' ? 'new' : 'old',
					value: { id, cardType: 'text', cardData: {} }
				})),
				sections: []
			}
		);
		const finding = (card: string, what: string) => ({
			layer: 'visual' as const,
			kind: 'regression' as const,
			view: 'v',
			what,
			card
		});
		const findings = [
			finding('a', 'rect 0,0 → 0,10'),
			finding('b', 'rect 0,100 → 0,100,1'),
			finding('c', 'rect 0,200 → 0,250')
		];
		blameIndex(findings, records, { a: 0, b: 100, c: 200 });
		expect(findings.map((entry) => entry.kind)).toEqual(['regression', 'index', 'index']);
		// An unrelated reorder is not blamed on the stale card: order leaves stale cards out.
		const order = compareContent(
			content([item('a'), item('b'), item('c')]),
			content([item('c'), item('b'), item('a')]),
			{ ...release, records }
		);
		expect(order.filter((entry) => entry.kind === 'regression').length).toBeGreaterThan(0);
	});
});
