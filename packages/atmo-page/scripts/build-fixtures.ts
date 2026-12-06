/**
 * Writes the four fixture sites to `fixtures/<name>/bundle.json`.
 *
 * - `bento` is a real site from the snapshot, converted with `migrate()`; its raw legacy records
 *   are stored next to it in `legacy.json`.
 * - `linktree`, `sections` and `multipage` are written by hand below, with made-up accounts.
 *
 * A bundle holds everything a reader needs offline: `site/self`, its pages, and the records the
 * pages refer to. Blobs of made-up accounts are generated PNGs in `blobs/`.
 */
import { createHash } from 'node:crypto';
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { crc32, deflateSync } from 'node:zlib';
import { migrate } from '../src/migrate.ts';
import { toColor } from '../src/palette.ts';
import type { Node, Page, Site } from '../src/types.ts';
import { handleOf, readCollection, readRepo, SNAPSHOT } from './snapshot.ts';

interface BundleRecord {
	uri: string;
	value: unknown;
}

export interface Bundle {
	did: string;
	handle: string;
	/** Where the account's blobs can be fetched; absent for made-up accounts. */
	pds?: string;
	/** cid → file next to the bundle, for blobs that exist only in this fixture. */
	blobs?: Record<string, string>;
	records: BundleRecord[];
}

const root = fileURLToPath(new URL('../fixtures/', import.meta.url));

function write(name: string, bundle: Bundle, files: Record<string, Buffer | string> = {}): void {
	const dir = `${root}${name}/`;
	rmSync(dir, { recursive: true, force: true });
	mkdirSync(`${dir}blobs`, { recursive: true });
	writeFileSync(`${dir}bundle.json`, JSON.stringify(bundle, null, '\t') + '\n');
	for (const [file, data] of Object.entries(files)) writeFileSync(`${dir}${file}`, data);
}

// --- Generated blobs -------------------------------------------------------------------------

function chunk(type: string, data: Buffer): Buffer {
	const body = Buffer.concat([Buffer.from(type), data]);
	const out = Buffer.alloc(body.length + 8);
	out.writeUInt32BE(data.length, 0);
	body.copy(out, 4);
	out.writeUInt32BE(crc32(body), body.length + 4);
	return out;
}

/** A small PNG: a diagonal two-colour gradient with a lighter disc in the middle. */
function png(size: number, from: [number, number, number], to: [number, number, number]): Buffer {
	const raw = Buffer.alloc(size * (size * 3 + 1));
	for (let y = 0; y < size; y++) {
		for (let x = 0; x < size; x++) {
			const t = (x + y) / (2 * size);
			const disc = Math.hypot(x - size / 2, y - size / 2) < size / 4 ? 40 : 0;
			for (let c = 0; c < 3; c++) {
				raw[y * (size * 3 + 1) + 1 + x * 3 + c] = Math.min(
					255,
					from[c] + (to[c] - from[c]) * t + disc
				);
			}
		}
	}
	const header = Buffer.alloc(13);
	header.writeUInt32BE(size, 0);
	header.writeUInt32BE(size, 4);
	header.set([8, 2, 0, 0, 0], 8);
	return Buffer.concat([
		Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
		chunk('IHDR', header),
		chunk('IDAT', deflateSync(raw)),
		chunk('IEND', Buffer.alloc(0))
	]);
}

/** CIDv1, raw codec, sha-256, base32: what a PDS returns for an uploaded blob. */
function cid(data: Buffer): string {
	const bytes = Buffer.concat([
		Buffer.from([1, 0x55, 0x12, 0x20]),
		createHash('sha256').update(data).digest()
	]);
	const alphabet = 'abcdefghijklmnopqrstuvwxyz234567';
	let bits = '';
	for (const byte of bytes) bits += byte.toString(2).padStart(8, '0');
	let out = 'b';
	for (let i = 0; i < bits.length; i += 5)
		out += alphabet[parseInt(bits.slice(i, i + 5).padEnd(5, '0'), 2)];
	return out;
}

class Blobs {
	files: Record<string, Buffer> = {};
	index: Record<string, string> = {};
	image(from: [number, number, number], to: [number, number, number], size = 256) {
		const data = png(size, from, to);
		const id = cid(data);
		this.files[`blobs/${id}.png`] = data;
		this.index[id] = `blobs/${id}.png`;
		return {
			image: { $type: 'blob', ref: { $link: id }, mimeType: 'image/png', size: data.length },
			alt: '',
			aspectRatio: { width: size, height: size }
		} as unknown as NonNullable<Site['icon']>;
	}
}

// --- Small builders --------------------------------------------------------------------------

const at = (did: string, collection: string, rkey: string) => `at://${did}/${collection}/${rkey}`;
const uri = <T>(value: string) => value as T;
type Uri = NonNullable<Site['canonicalUrl']>;
type AtUri = Site['home'];

const text = (id: string, value: string, extra: Partial<Node> = {}): Node => ({
	id,
	kind: 'leaf',
	content: { $type: 'page.atmo.content#text', text: value, format: 'markdown' },
	...extra
});
const link = (id: string, href: string, title: string, extra: Partial<Node> = {}): Node => ({
	id,
	kind: 'leaf',
	content: { $type: 'page.atmo.content#link', uri: uri<Uri>(href), title },
	...extra
});
const button = (id: string, href: string, title: string): Node =>
	link(id, href, title, { presentation: { $type: 'page.atmo.presentation#button' } });
const icon = (id: string, platform: string, href: string): Node =>
	link(id, href, platform, { presentation: { $type: 'page.atmo.presentation#icon', platform } });
const cell = (x: number, y: number, width: number, height: number) => ({ x, y, width, height });
const place = (wide: ReturnType<typeof cell>, narrow: ReturnType<typeof cell>) => ({
	placement: { $type: 'page.atmo.placement#gridCell' as const, default: narrow, wide }
});
const profile = (position: 'side' | 'top'): Node => ({
	id: 'profile',
	kind: 'leaf',
	preset: 'profile',
	content: { $type: 'page.atmo.content#profile' },
	presentation: { $type: 'page.atmo.presentation#profile', position }
});
/** Content types no reader knows, to exercise the fallback rules. */
const unknownWithFallback = (id: string, extra: Partial<Node> = {}): Node => ({
	id,
	kind: 'leaf',
	content: { $type: 'com.example.newsletter#signup', list: 'weekly' } as unknown as Node['content'],
	fallback: {
		title: 'Subscribe to the newsletter',
		uri: uri<Uri>('https://example.com/newsletter'),
		description: 'One short email a week.'
	},
	...extra
});
const unknownWithoutFallback = (id: string, extra: Partial<Node> = {}): Node => ({
	id,
	kind: 'leaf',
	content: { $type: 'com.example.widget#confetti', amount: 40 } as unknown as Node['content'],
	...extra
});

const bskyProfile = (did: string, displayName: string, description: string): BundleRecord => ({
	uri: at(did, 'app.bsky.actor.profile', 'self'),
	value: { $type: 'app.bsky.actor.profile', displayName, description }
});

// --- 1. Bento: a real site from the snapshot --------------------------------------------------

function bento(): void {
	const did = 'did:plc:rhtpge6t4ctpmunosreikizw';
	const repo = readRepo(did);
	const result = migrate(repo)!;
	const profiles = readCollection(did, 'app.bsky.actor.profile');
	const pds = JSON.parse(readFileSync(`${SNAPSHOT}/repos/${did}/app.blento.card.json`, 'utf8')).pds;
	// The migration writes no unknown content types any more (decision 55). Two nodes from another
	// app are appended to the grid, after the migrated cards, to exercise the fallback rules.
	const grid = result.pages[0].value.sections!.find((section) => section.preset === 'grid')!;
	const bottom = Math.max(
		...grid.children!.map((node) => {
			const wide = (node.placement as { wide?: { y: number; height: number } }).wide;
			return wide ? wide.y + wide.height : 0;
		})
	);
	const narrowBottom = Math.max(
		...grid.children!.map((node) => {
			const narrow = (node.placement as { default?: { y: number; height: number } }).default;
			return narrow ? narrow.y + narrow.height : 0;
		})
	);
	grid.children!.push(
		unknownWithFallback('other-app-1', place(cell(0, bottom, 4, 2), cell(0, narrowBottom, 8, 2))),
		unknownWithoutFallback(
			'other-app-2',
			place(cell(4, bottom, 4, 2), cell(0, narrowBottom + 2, 8, 2))
		)
	);
	write(
		'bento',
		{
			did,
			handle: handleOf(did)!,
			pds,
			records: [
				result.site,
				...result.pages.map(({ uri, value }) => ({ uri, value })),
				...profiles.map(({ uri, value }) => ({ uri, value }))
			]
		},
		{
			'legacy.json': JSON.stringify({ ...repo, profile: profiles }, null, '\t') + '\n',
			'todo.json': JSON.stringify({ todo: result.todo, notes: result.notes }, null, '\t') + '\n'
		}
	);
}

// --- 2. Linktree ------------------------------------------------------------------------------

function linktree(): void {
	const did = 'did:plc:linktreefixture2345abcde';
	const blobs = new Blobs();
	const pageUri = at(did, 'page.atmo.page', '3mfx2aaaaaa2a');
	const site: Site = {
		$type: 'page.atmo.site',
		home: uri<AtUri>(pageUri),
		name: 'Mira Okafor',
		description: 'Illustrator and print maker in Rotterdam. New work every Friday.',
		icon: blobs.image([139, 92, 246], [236, 72, 153]),
		theme: {
			preset: 'soft-1',
			scheme: 'light',
			accent: toColor('violet'),
			base: toColor('zinc'),
			bodyFont: { family: 'Nunito', generic: 'rounded' },
			headingFont: { family: 'Nunito', generic: 'rounded' },
			cardRadius: 'lg',
			buttonRadius: 'full',
			// A value from a newer vocabulary: readers fall back to the default (`flat`).
			surface: 'glass',
			density: 'spacious'
		}
	};
	const page: Page = {
		$type: 'page.atmo.page',
		site: uri<AtUri>(at(did, 'page.atmo.site', 'self')),
		path: '/',
		preset: 'links',
		sections: [
			profile('top'),
			{
				id: 'links',
				kind: 'container',
				preset: 'links',
				layout: { $type: 'page.atmo.layout#flow' },
				style: { width: 'narrow' },
				children: [
					button('shop', 'https://example.com/shop', 'Print shop'),
					button('commissions', 'https://example.com/commissions', 'Commissions are open'),
					button('newsletter', 'https://example.com/newsletter', 'Monthly newsletter'),
					link('press', 'https://example.com/press', 'Press kit', {
						content: {
							$type: 'page.atmo.content#link',
							uri: uri<Uri>('https://example.com/press'),
							title: 'Press kit',
							description: 'Bio, portraits and logos for editors.'
						}
					}),
					unknownWithFallback('signup'),
					unknownWithoutFallback('confetti'),
					// A vCard is a core link (decision 56).
					link(
						'contact',
						`data:text/vcard;charset=utf-8,${encodeURIComponent('BEGIN:VCARD\nVERSION:4.0\nFN:Mira Okafor\nEMAIL:mira@example.com\nEND:VCARD')}`,
						'Save my contact'
					),
					{
						id: 'socials',
						kind: 'container',
						layout: {
							$type: 'page.atmo.layout#flow',
							direction: 'horizontal',
							wrap: true,
							align: 'center'
						},
						children: [
							icon('bluesky', 'bluesky', 'https://bsky.app/profile/mira.example.com'),
							icon('instagram', 'instagram', 'https://instagram.com/mira.example'),
							icon('youtube', 'youtube', 'https://youtube.com/@mira.example'),
							icon('mail', 'mail', 'mailto:mira@example.com'),
							icon('germ', 'germ', `https://landing.ger.mx/newUser/web#${did}`)
						]
					}
				]
			}
		]
	};
	write(
		'linktree',
		{
			did,
			handle: 'mira.example.com',
			blobs: blobs.index,
			records: [
				{ uri: at(did, 'page.atmo.site', 'self'), value: site },
				{ uri: pageUri, value: page }
			]
		},
		blobs.files
	);
}

// --- Blog records shared by the last two fixtures ---------------------------------------------

function blog(did: string, origin: string) {
	const publication = at(did, 'site.standard.publication', '3mfxpub22222a');
	const document = (rkey: string, title: string, publishedAt: string, rest: object) => ({
		uri: at(did, 'site.standard.document', rkey),
		value: { $type: 'site.standard.document', site: publication, title, publishedAt, ...rest }
	});
	const records: BundleRecord[] = [
		{
			uri: publication,
			value: { $type: 'site.standard.publication', url: origin, name: 'Field notes' }
		},
		document(
			'3mfxdoc22222a',
			'Why I moved my site into my own repository',
			'2026-11-20T09:00:00.000Z',
			{
				path: '/blog/3mfxdoc22222a',
				description: 'Owning the data turned out to be the easy part.',
				textContent: 'For years my site lived in a database I could not see.',
				content: {
					$type: 'at.markpub.markdown',
					flavor: 'gfm',
					text: {
						$type: 'at.markpub.text',
						markdown:
							'For years my site lived in a database I could not see.\n\n## What changed\n\nThe pages are now **records in my own repository**. Any reader can show them:\n\n- the hosted editor\n- a static page like this one\n- something I have not thought of yet\n\nThe format is small on purpose. Read more in the [workbook](https://example.com/workbook).\n\n```\nsite/self -> page\n```\n'
					}
				}
			}
		),
		document('3mfxdoc22223b', 'A week with the bento grid', '2026-10-02T15:30:00.000Z', {
			path: '/blog/3mfxdoc22223b',
			description: 'Notes on arranging a page out of cards.',
			textContent:
				'A grid of cards looks simple.\n\nIt took a week to find out which cards I actually wanted on the page, and which were only there because they were available.'
		}),
		document('3mfxdoc22224c', 'Sketchbook, September', '2026-09-12T08:00:00.000Z', {
			path: '/blog/3mfxdoc22224c',
			description: 'Written in an editor this reader does not know.',
			content: { $type: 'com.example.blocks#document', blocks: [] }
		}),
		// A document of another publication: lists and item pages filtered by publication skip it.
		{
			uri: at(did, 'site.standard.document', '3mfxdoc22225d'),
			value: {
				$type: 'site.standard.document',
				site: at(did, 'site.standard.publication', '3mfxpub22223b'),
				title: 'Changelog for an unrelated project',
				publishedAt: '2026-11-25T12:00:00.000Z',
				path: '/changelog',
				textContent: 'Not part of the blog.'
			}
		}
	];
	return { publication, records };
}

// --- 3. Sections page -------------------------------------------------------------------------

function sectionsPage(): void {
	const did = 'did:plc:sectionsfixture2345abcde';
	const blobs = new Blobs();
	const pageUri = at(did, 'page.atmo.page', '3mfx2bbbbbb2b');
	const { publication, records } = blog(did, 'https://studio.example.com');
	const site: Site = {
		$type: 'page.atmo.site',
		home: uri<AtUri>(pageUri),
		name: 'Halden Studio',
		description: 'A two-person studio for maps, signage and wayfinding.',
		icon: blobs.image([14, 165, 233], [99, 102, 241]),
		publication: uri<AtUri>(publication),
		theme: {
			preset: 'studio-1',
			scheme: 'dark',
			accent: toColor('sky'),
			base: toColor('slate'),
			bodyFont: { family: 'Inter', generic: 'sans' },
			headingFont: { family: 'Fraunces', generic: 'serif' },
			cardRadius: 'md',
			buttonRadius: 'md',
			surface: 'bordered',
			density: 'normal'
		}
	};
	const card = (id: string, title: string, body: string): Node =>
		text(id, `### ${title}\n\n${body}`, { style: { surface: 'base' } });
	const page: Page = {
		$type: 'page.atmo.page',
		site: uri<AtUri>(at(did, 'page.atmo.site', 'self')),
		path: '/',
		preset: 'sections',
		sections: [
			profile('top'),
			text(
				'intro',
				'## We make places easier to read\n\nHalden Studio designs maps and signs for parks, campuses and transit. We start on foot, with a notebook, and end with something a visitor understands in **three seconds**.',
				{ preset: 'text', style: { width: 'narrow' } }
			),
			{
				id: 'work',
				kind: 'container',
				preset: 'grid',
				label: 'Selected work',
				layout: {
					$type: 'page.atmo.layout#grid',
					default: { columns: 1 },
					wide: { columns: 3 },
					rows: 'auto'
				},
				children: [
					card('work-1', 'Harbour loop', 'A 9 km walking route, marked with 140 enamel signs.'),
					card('work-2', 'Campus north', 'One map system for 31 buildings and four entrances.'),
					{
						id: 'work-3',
						kind: 'leaf',
						content: {
							$type: 'page.atmo.content#location',
							latitude: '59.1229',
							longitude: '11.3875',
							name: 'Halden, Norway',
							zoom: 11
						},
						placement: {
							$type: 'page.atmo.placement#gridCell',
							default: { width: 1, height: 1 },
							wide: { width: 1, height: 2 }
						}
					},
					{
						id: 'work-4',
						kind: 'leaf',
						content: {
							...blobs.image([30, 41, 59], [56, 189, 248], 320),
							$type: 'page.atmo.content#image',
							alt: 'Abstract blue gradient with a pale disc, standing in for a photo of a trail sign'
						}
					},
					unknownWithFallback('work-5', { style: { surface: 'accent' } })
				]
			},
			{
				// A section kind from the future: unknown layout, unknown content. A reader shows the
				// fallback and stacks the children.
				id: 'testimonials',
				kind: 'container',
				layout: { $type: 'com.example.layout#carousel', interval: 5 } as unknown as Node['layout'],
				content: {
					$type: 'com.example.content#carouselHeader',
					title: 'Kind words'
				} as unknown as Node['content'],
				fallback: { title: 'Kind words' },
				children: [
					text(
						'quote-1',
						'> "We stopped getting lost in our own building." — Facilities, Campus north'
					),
					unknownWithoutFallback('quote-2')
				]
			},
			{
				id: 'contact',
				kind: 'container',
				preset: 'links',
				label: 'Get in touch',
				layout: { $type: 'page.atmo.layout#flow' },
				style: { width: 'narrow' },
				children: [
					button('mail', 'mailto:hello@studio.example.com', 'hello@studio.example.com'),
					link('bsky', 'https://bsky.app/profile/studio.example.com', 'Follow our work in progress')
				]
			},
			{
				// A list of Bluesky posts, read live from the public AppView (Bluesky's own account,
				// since the fixture account does not exist).
				id: 'bluesky',
				kind: 'container',
				preset: 'list',
				label: 'On Bluesky',
				layout: { $type: 'page.atmo.layout#flow' },
				style: { width: 'narrow' },
				inputs: [
					{
						name: 'main',
						source: {
							$type: 'page.atmo.source#query',
							target: {
								$type: 'page.atmo.source#endpoint',
								uri: uri<Uri>('https://public.api.bsky.app')
							},
							method: 'app.bsky.feed.getAuthorFeed',
							params: {
								actor: 'did:plc:z72i7hdynmk6r22z27h6tvur',
								filter: 'posts_no_replies',
								limit: 3
							}
						},
						freshness: { maxAge: 300 }
					}
				],
				generatedChildren: {
					input: 'main',
					binding: { $type: 'page.atmo.binding#items', path: 'feed', view: 'post' },
					maxItems: 3
				},
				fallback: {
					title: 'Bluesky on Bluesky',
					uri: uri<Uri>('https://bsky.app/profile/bsky.app')
				}
			},
			{
				id: 'posts',
				kind: 'container',
				preset: 'list',
				label: 'Field notes',
				layout: { $type: 'page.atmo.layout#flow' },
				style: { width: 'narrow' },
				inputs: [
					{
						name: 'main',
						source: {
							$type: 'page.atmo.source#repoRecords',
							collection: 'site.standard.document'
						},
						freshness: { maxAge: 300 }
					}
				],
				generatedChildren: {
					input: 'main',
					binding: { $type: 'page.atmo.binding#documents', publication: uri<AtUri>(publication) },
					maxItems: 3
				}
			}
		]
	};
	write(
		'sections',
		{
			did,
			handle: 'studio.example.com',
			blobs: blobs.index,
			records: [
				{ uri: at(did, 'page.atmo.site', 'self'), value: site },
				{ uri: pageUri, value: page },
				...records
			]
		},
		blobs.files
	);
}

// --- 4. Multipage (samuel.fm style) -----------------------------------------------------------

function multipage(): void {
	const did = 'did:plc:multipagefixture345abcde';
	const blobs = new Blobs();
	const siteUri = uri<AtUri>(at(did, 'page.atmo.site', 'self'));
	const pageUri = (rkey: string) => at(did, 'page.atmo.page', rkey);
	const [home, about, blogPage, post] = [
		'3mfx2cccccc2a',
		'3mfx2cccccc2b',
		'3mfx2cccccc2c',
		'3mfx2cccccc2d'
	].map(pageUri);
	const { publication, records } = blog(did, 'https://jonas.example.com');
	const postUri = at(did, 'app.bsky.feed.post', '3mfxpost2222a');
	const documents = (id: string, maxItems?: number, extra: Partial<Node> = {}): Node => ({
		id,
		kind: 'container',
		preset: 'list',
		layout: { $type: 'page.atmo.layout#flow' },
		inputs: [
			{
				name: 'main',
				source: {
					$type: 'page.atmo.source#repoRecords',
					collection: 'site.standard.document'
				}
			}
		],
		generatedChildren: compactMax({
			input: 'main',
			binding: {
				$type: 'page.atmo.binding#documents' as const,
				publication: uri<AtUri>(publication),
				itemPage: uri<AtUri>(post)
			},
			maxItems
		}),
		...extra
	});
	const site: Site = {
		$type: 'page.atmo.site',
		home: uri<AtUri>(home),
		// No name, description or icon: all three come from the Bluesky profile below.
		canonicalUrl: uri<Uri>('https://jonas.example.com'),
		publication: uri<AtUri>(publication),
		navigation: [
			{ label: 'Home', uri: uri<Uri>(home) },
			{ label: 'About', uri: uri<Uri>(about) },
			{ label: 'Blog', uri: uri<Uri>(blogPage) },
			{ label: 'GitHub', uri: uri<Uri>('https://github.com/jonas-example') }
		],
		theme: {
			preset: 'classic-1',
			scheme: 'auto',
			accent: toColor('amber'),
			base: toColor('stone'),
			bodyFont: { generic: 'sans' },
			headingFont: { generic: 'sans' },
			cardRadius: 'xl',
			buttonRadius: 'xl',
			surface: 'flat',
			density: 'normal'
		}
	};
	const pages: Record<string, Page> = {
		[home]: {
			$type: 'page.atmo.page',
			site: siteUri,
			path: '/',
			preset: 'bento',
			sections: [
				profile('side'),
				{
					id: 'grid',
					kind: 'container',
					preset: 'grid',
					layout: {
						$type: 'page.atmo.layout#grid',
						default: { columns: 4 },
						wide: { columns: 8 },
						rows: 'square'
					},
					children: [
						text(
							'hello',
							'I build small tools for the open social web and write about what I learn.',
							{
								style: { textSize: 'xl', verticalAlign: 'center' },
								...place(cell(0, 0, 4, 2), cell(0, 0, 4, 2))
							}
						),
						{
							id: 'post',
							kind: 'leaf',
							label: 'Pinned post',
							content: { $type: 'page.atmo.content#recordRef', uri: uri<AtUri>(postUri) },
							fallback: {
								title: 'Pinned post on Bluesky',
								uri: uri<Uri>('https://bsky.app/profile/jonas.example.com/post/3mfxpost2222a')
							},
							...place(cell(4, 0, 4, 2), cell(0, 2, 4, 2))
						},
						documents('latest', 2, {
							label: 'Latest posts',
							style: { surface: 'base' },
							...place(cell(0, 2, 4, 3), cell(0, 4, 4, 3))
						}),
						link('about-link', about, 'About me', {
							presentation: { $type: 'page.atmo.presentation#button' },
							...place(cell(4, 2, 2, 1), cell(0, 7, 2, 1))
						}),
						{
							...icon('github', 'github', 'https://github.com/jonas-example'),
							...place(cell(6, 2, 1, 1), cell(2, 7, 1, 1))
						},
						{
							id: 'talk',
							kind: 'leaf',
							content: {
								$type: 'page.atmo.content#embed',
								uri: uri<Uri>('https://www.youtube.com/watch?v=aqz-KE-bpKQ'),
								provider: 'youtube',
								title: 'Big Buck Bunny'
							},
							...place(cell(4, 3, 4, 2), cell(0, 8, 4, 2))
						},
						unknownWithFallback('signup', {
							style: { surface: 'accent' },
							...place(cell(0, 5, 4, 1), cell(0, 10, 4, 1))
						}),
						unknownWithoutFallback('confetti', place(cell(4, 5, 2, 1), cell(0, 11, 2, 1))),
						{
							id: 'clock',
							kind: 'leaf',
							label: 'Leipzig',
							content: { $type: 'page.atmo.card#clock', timezone: 'Europe/Berlin' },
							...place(cell(6, 5, 2, 1), cell(2, 11, 2, 1))
						},
						{
							id: 'countdown',
							kind: 'leaf',
							label: 'Until the conference',
							content: { $type: 'page.atmo.card#countdown', target: '2027-03-20T09:00:00.000Z' },
							fallback: { title: 'Conference on 20 March 2027' },
							...place(cell(0, 6, 4, 1), cell(0, 12, 4, 1))
						},
						{
							// A DASL web tile: this reader runs no tiles and shows the fallback.
							id: 'game',
							kind: 'leaf',
							content: {
								$type: 'page.atmo.content#tile',
								uri: uri<AtUri>('at://did:plc:257wekqxg4hyapkq6k47igmp/ing.dasl.masl/3n3nbvmmxj22k')
							},
							fallback: {
								title: 'Paper Aces',
								uri: uri<Uri>(
									'https://apps.atmo.tools/app/did:plc:257wekqxg4hyapkq6k47igmp/3n3nbvmmxj22k'
								),
								description: 'A small game. Play it in a tile-capable reader.'
							},
							...place(cell(4, 6, 2, 1), cell(0, 13, 2, 1))
						},
						{
							// A non-Atmosphere API through tools.atmo (decision 55).
							id: 'github-profile',
							kind: 'leaf',
							content: { $type: 'page.atmo.content#view', input: 'main' },
							inputs: [
								{
									name: 'main',
									source: {
										$type: 'page.atmo.source#query',
										target: {
											$type: 'page.atmo.source#endpoint',
											uri: uri<Uri>('https://api.atmo.tools')
										},
										method: 'tools.atmo.api.getGithubProfile',
										params: { user: 'jonas-example' }
									},
									freshness: { maxAge: 3600 }
								}
							],
							fallback: {
								title: 'jonas-example on GitHub',
								uri: uri<Uri>('https://github.com/jonas-example')
							},
							...place(cell(6, 6, 2, 1), cell(2, 13, 2, 1))
						}
					]
				}
			]
		},
		[about]: {
			$type: 'page.atmo.page',
			site: siteUri,
			path: '/about',
			title: 'About',
			preset: 'sections',
			// A page may override single theme fields; everything else comes from the site.
			theme: { accent: toColor('rose') },
			sections: [
				text(
					'about',
					'# About\n\nI am Jonas, a developer in Leipzig. I worked on payment systems for eight years and now build **small, boring, reliable** tools.\n\nThis site is three records in my own repository: a site, a few pages, and the posts they list. If the app I made it with disappears, the site does not.\n\n- Email: [jonas@example.com](mailto:jonas@example.com)\n- Code: [github.com/jonas-example](https://github.com/jonas-example)',
					{ preset: 'text', style: { width: 'narrow' } }
				)
			]
		},
		[blogPage]: {
			$type: 'page.atmo.page',
			site: siteUri,
			path: '/blog',
			title: 'Blog',
			preset: 'sections',
			sections: [
				text('blog-title', '# Blog', { style: { width: 'narrow' } }),
				documents('posts', undefined, { style: { width: 'narrow' } })
			]
		},
		[post]: {
			$type: 'page.atmo.page',
			site: siteUri,
			// The item page: one page for every document of the publication.
			path: '/blog/:rkey',
			preset: 'sections',
			sections: [
				{
					id: 'document',
					kind: 'leaf',
					style: { width: 'narrow' },
					content: {
						$type: 'page.atmo.content#recordRef',
						context: {
							$type: 'page.atmo.source#routeRecord',
							param: 'rkey',
							collection: 'site.standard.document',
							filter: {
								$type: 'page.atmo.source#documentFilter',
								publication: uri<AtUri>(publication)
							}
						}
					}
				}
			]
		}
	};
	write(
		'multipage',
		{
			did,
			handle: 'jonas.example.com',
			blobs: blobs.index,
			records: [
				{ uri: siteUri, value: site },
				...Object.entries(pages).map(([key, value]) => ({ uri: key, value })),
				bskyProfile(did, 'Jonas Weber', 'Small tools for the open social web. Leipzig.'),
				{
					uri: postUri,
					value: {
						$type: 'app.bsky.feed.post',
						text: 'Moved my whole site into my repository this weekend. Two reads and it renders.',
						createdAt: '2026-11-22T18:04:00.000Z'
					}
				},
				...records
			]
		},
		blobs.files
	);
}

function compactMax<T extends { maxItems?: number }>(value: T): T {
	if (value.maxItems === undefined) delete value.maxItems;
	return value;
}

bento();
linktree();
sectionsPage();
multipage();
console.log('wrote fixtures/{bento,linktree,sections,multipage}');
