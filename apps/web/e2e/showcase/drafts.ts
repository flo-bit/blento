import {
	applyCalls,
	blankSection,
	diffCalls,
	pasteFile,
	setColor,
	setPreset,
	setScheme,
	startSite,
	toDraft
} from '@atmo-dev/kit/page-editor/core';
import type { PageNode } from '@atmo-dev/kit/page';
import { fonts } from '@atmo-dev/kit/page-theme';
import { newGuest, readTrial, trialWriter } from '#lib/page-editor/guest.ts';
import { patchBlock, type BlockKind } from '#lib/page/blocks.ts';
import { withSectionLook, type SectionLook } from '#lib/page/section-look.ts';
import { withFeed } from '#lib/page/feed.ts';
import { illustration } from './art.ts';
import { create, type Piece } from '#lib/page-blocks/studio/scene.ts';
import { catalog, type Site } from './catalog.ts';

// Only called from the temporary Playwright context, never by an app route.
export async function prepare(site: Site) {
	if (await readTrial()) throw Error('Expected an empty, isolated guest context');
	const doc = newGuest(),
		draft = toDraft(doc);
	startSite(draft, 'sections');
	const page = draft.pages[0];
	draft.site.value.name = catalog[site][0];
	const sections: PageNode[] = [];
	page.value.sections = sections;
	let seq = 0;
	const id = () => `piece-${++seq}`;
	type Font = keyof typeof fonts;
	const font = (key: Font) => ({ family: fonts[key].family, generic: fonts[key].generic });
	const serif = 'source-serif-4',
		mono = 'geist-mono',
		sans = 'geist',
		round = 'nunito';
	function theme(
		accent: string,
		heading: Font,
		body: Font,
		scheme: 'dark' | 'light' = 'light',
		base = 'stone'
	) {
		setPreset(draft, heading === round ? 'playful-1' : 'minimal-1');
		setColor(draft, 'accent', accent);
		setColor(draft, 'base', base);
		setScheme(draft, scheme);
		Object.assign(draft.site.value.theme as object, {
			headingFont: font(heading),
			bodyFont: font(body)
		});
	}
	function text(value: string): PageNode {
		return { id: id(), kind: 'leaf', content: { $type: 'page.atmo.content#text', text: value } };
	}
	function link(title: string, slug: string, description?: string): PageNode {
		return {
			id: id(),
			kind: 'leaf',
			content: {
				$type: 'page.atmo.content#link',
				uri: `https://${slug}.example/`,
				title,
				...(description && { description })
			}
		};
	}
	function action(title: string, slug: string): PageNode {
		return { ...link(title, slug), presentation: { $type: 'page.atmo.presentation#button' } };
	}
	const alt = {
		sea0: 'A line of pilings leads out to a lighthouse in the mist.',
		sea1: 'Dark pier posts receding into a grey sea.',
		sea2: 'A low sun and the light on the headland.',
		sea3: 'A reef of exposed rocks at low tide.',
		sea4: 'Birds pass in front of the setting sun.',
		sea5: 'A small sailboat between two headlands.',
		orbit: 'Pink and orange threads orbit a sun on the album sleeve.',
		room: 'Pepper, a black cat, watching over a cup of tea by the kitchen window.',
		fern: 'A branching algorithm drawn in lime on a grid.',
		court0: 'A concrete courtyard in morning light.',
		court2: 'Light spills from the kitchen windows at dusk.',
		port1: 'Painted houses tumble down the hill to the harbour.',
		port2: 'A small red and white sailing boat in the bay.',
		cue: 'An audio waveform with a marker between two sounds.',
		modem: 'A pixel kitten on a rainbow among the stars.',
		pear: 'A red halftone pear on a pink ground.',
		press: 'Cream fern silhouettes on a deep blue cyanotype.'
	};
	async function photo(name: keyof typeof alt, wide = false, label?: string) {
		const file = await illustration(name, wide);
		const call = pasteFile(doc, file, URL.createObjectURL(file), { page: page.rkey, id: id() });
		if (call?.name !== 'insertNode') throw Error(name);
		for (const task of call.args.tasks ?? []) {
			if (task.kind !== 'uploadImage') throw Error(name);
			draft.tasks.push({ ...task, alt: alt[name] });
		}
		return { ...call.args.node, ...(label && { label }) };
	}
	type Options = Record<string, unknown>;
	const full: SectionLook = { width: 'full', space: 'flush' },
		wide: SectionLook = { width: 'wide', space: 'compact' },
		narrow: SectionLook = { width: 'narrow', space: 'compact' };
	const paper = (color: string): SectionLook => ({ ...full, surface: 'solid', color });
	function block(
		preset: BlockKind,
		children: (PageNode | string)[],
		options: Options = {},
		look: SectionLook = {}
	) {
		const node = {
			...blankSection('links', id()),
			preset,
			children: children.map((v) => (typeof v === 'string' ? text(v) : v))
		};
		delete node.style;
		sections.push(withSectionLook(patchBlock(node, options), look));
	}
	function prose(value: string, look: SectionLook = narrow) {
		const node = blankSection('text', id());
		node.content = { $type: 'page.atmo.content#text', text: value, format: 'markdown' };
		sections.push(withSectionLook(node, look));
	}
	const gallery = (images: PageNode[], options: Options = {}, look: SectionLook = wide) =>
		block('gallery', images, { rounded: false, columns: images.length, ...options }, look);
	const strip = (words: string[], color: string) =>
		block('marquee', words, { speed: 'Slow' }, paper(color));
	function layer(
		kind: Piece['kind'],
		slot: number,
		x: number,
		y: number,
		width: number,
		angle = 0,
		color = '#131313',
		face: Piece['face'] = 'Poster'
	) {
		return { ...create(kind, 'cover', slot), x, y, width, angle, color, face };
	}
	switch (site) {
		case 'tide':
			theme('amber', serif, mono, 'dark', 'neutral');
			block(
				'hero',
				['Salt air', 'Ida Rook   /   North Sea, 2024–26', await photo('sea0', true)],
				{ position: 6, overlay: 12, phoneFrame: { x: 660, y: 500, zoom: 100 } },
				full
			);
			gallery(
				[
					await photo('sea1', false, '01  Pilings'),
					await photo('sea2', false, '02  Beacon'),
					await photo('sea3', false, '03  Skerries'),
					await photo('sea5', false, '04  Inlet')
				],
				{ gap: 'Small' },
				wide
			);
			block(
				'split',
				[
					'Low winter sun',
					'I made this series on the last train out and the first train home. A roll of film per journey, always facing east.',
					await photo('sea4'),
					action('Print enquiries', 'prints.ida')
				],
				{ side: 'right', shape: 'square' },
				wide
			);
			break;
		case 'orbit':
			theme('fuchsia', sans, mono, 'dark', 'zinc');
			strip(
				['✳ LIO STATIC', 'NEW LP   /   TWO ORBITS', 'SIDE A  18:06', 'SIDE B  19:42', '✳ OUT NOW'],
				'#ff809f'
			);
			block(
				'split',
				[
					'Two Orbits',
					'Lio Static   /   LS–03\n\nTape loops for the last bus home. Recorded over two nights in the old planetarium.',
					await photo('orbit'),
					action('Listen', 'listen.liostatic'),
					action('Buy vinyl', 'vinyl.liostatic')
				],
				{ proportion: 'large' },
				wide
			);
			block(
				'timeline',
				[
					'12 FEB',
					'Glasgow',
					'Signal Room · with Ana Moss',
					'14 FEB',
					'Leeds',
					'The Intake · quadraphonic set',
					'16 FEB',
					'Bristol',
					'Kiln Hall · with Body Double'
				],
				{ dots: 'number' },
				narrow
			);
			break;
		case 'kitchen':
			theme('orange', round, serif);
			block(
				'split',
				[
					'Hi, I’m Nell!',
					'Come in, the kettle’s on. I mend jumpers, bake on Sundays and share a windowsill with Pepper.',
					await photo('room')
				],
				{ side: 'right', position: 4 },
				{ surface: 'solid', color: '#ffe9ca', space: 'compact' }
			);
			block('divider', [], { pattern: 'wave', accent: true }, narrow);
			block(
				'now',
				[
					'In the oven\nPear cake, with twice the ginger this time.',
					'On the needles\nA red scarf long enough to wrap around us both.',
					'On the sill\nTwo basil seedlings. The third met Pepper.'
				],
				{ layout: 'journal' },
				narrow
			);
			prose('### Around the kitchen table');
			block(
				'neighbors',
				[
					link('June’s allotment', 'junebug', 'Grows the pears.'),
					link('Darn good', 'darn', 'Taught me Swiss darning.')
				],
				{ random: false },
				narrow
			);
			break;
		case 'garden':
			theme('lime', mono, mono, 'dark', 'zinc');
			block(
				'split',
				[
					'/sprout',
					'I’m Ivo, a tools programmer in Ghent. This is my working notebook. Fork anything you find.',
					await photo('fern')
				],
				{ side: 'right', proportion: 'small' },
				{ space: 'compact' }
			);
			block('divider', [], { pattern: 'dots', accent: true }, narrow);
			prose(
				'## 01 / A tree in 14 lines\n\nEach branch hands its children a shorter version of itself. Stop at a length of two pixels and let the last call draw a leaf.\n\n`grow(x, y, length * 0.72, angle + turn)`\n\n[Read the source ↗](https://tree.sprout.example/)'
			);
			block(
				'accordion',
				[
					'02 / Why my build takes 90 ms',
					'I stopped walking the disk. The watcher hands the compiler one changed path at a time.',
					'03 / Notes on deletion',
					'Try removing a flag from your CLI. Who notices? Start by deleting one you added for yourself.'
				],
				{},
				narrow
			);
			block('now', ['Last tended\n9 December · The tree now takes a seed.'], {}, narrow);
			break;
		case 'court':
			theme('stone', sans, sans, 'light', 'neutral');
			block(
				'hero',
				['North Wall', 'Architecture & interiors   /   Antwerp'],
				{ tone: 'clear', position: 3, height: 'compact' },
				wide
			);
			gallery([await photo('court0', true)], { layout: 'Justified', gap: 'None' }, full);
			block(
				'split',
				[
					'House 07',
					'Mechelen, Belgium   ·   164 m²\n\nAn old brick boundary became the fourth wall of an open room. The kitchen catches the morning light; the bench opposite keeps the evening sun.',
					await photo('court2', true)
				],
				{ side: 'right', shape: 'landscape', order: 'text' },
				{ ...wide, corners: 'square' }
			);
			prose(
				'**North Wall**   ·   Bea Vos & Jon Maes   ·   [Studio enquiries](https://office.northwall.example/)'
			);
			break;
		case 'port':
			theme('red', serif, serif);
			block(
				'collage',
				[await photo('port1'), 'Post from\nProcida', '18 MAY', 'Day 06'],
				{
					paper: '#fff1d2',
					ratio: 'wide',
					sheets: ['cover'],
					pieces: [
						layer('photo', 0, 295, 505, 475, -6),
						layer('tape', -1, 264, 90, 150, 7, '#e1ba7c'),
						layer('tape', -1, 390, 908, 145, -15, '#e1ba7c'),
						layer('type', 1, 747, 535, 470, 0, '#123b7f', 'Editorial'),
						layer('burst', -1, 842, 207, 206, 10, '#da3f22'),
						layer('type', 2, 842, 207, 355, 10, '#fff5d5', 'Typewriter'),
						layer('type', 3, 740, 791, 430, 0, '#da3f22', 'Typewriter')
					]
				},
				{ space: 'compact' }
			);
			prose('**18 May**   /   A ferry, two lemons and a pocket full of blue pencils.');
			prose(
				'## The long way down\n\nThe woman at the bakery drew a map on the bag. Four turns, one church, then down a flight of steps so steep that the masts seemed to grow straight out of the street.'
			);
			block('divider', [], { pattern: 'wave', accent: true }, narrow);
			block(
				'split',
				[
					'17:40 · Marina Corricella',
					'I missed the boat drawing its sail. There are worse places to wait an hour.',
					await photo('port2')
				],
				{ side: 'right', shape: 'landscape' }
			);
			prose(
				'[← Ischia, in the rain](https://ischia.ferry.example/)   ·   [Next stop: Naples →](https://naples.ferry.example/)'
			);
			break;
		case 'cue':
			theme('violet', sans, sans, 'light', 'zinc');
			block(
				'hero',
				[
					'Find the good bit.',
					'Pip cuts long field recordings into clips. Press M when you hear something worth keeping.',
					action('Get Pip for Mac', 'get.pip'),
					action('Try a sample', 'demo.pip')
				],
				{ tone: 'clear', position: 4 },
				paper('#e4e0ff')
			);
			block(
				'split',
				[
					'Mark it now. Cut it later.',
					'A kingfisher, a passing train, the first clap in a quiet room. Pip saves the ten seconds before each marker, too.',
					await photo('cue')
				],
				{ side: 'left' },
				wide
			);
			block(
				'accordion',
				[
					'Can I use a pocket recorder?',
					'Yes. Drop in WAV, AIFF or FLAC files and add markers as you listen.',
					'Where does my audio go?',
					'Nowhere. Pip reads from your drive and exports a new file beside the original.',
					'Is it a subscription?',
					'No. The first ten exports are free. After that it’s €12, once.'
				],
				{},
				narrow
			);
			break;
		case 'modem':
			theme('pink', mono, mono, 'dark', 'slate');
			strip(
				[
					'☆ WELCOME 2 MY SITE ☆',
					'best viewed at 800 x 600',
					'✿ mia was here ✿',
					'NO HOTLINKING!!!'
				],
				'#f392ee'
			);
			block(
				'split',
				[
					'Kitty Dial-Up',
					'~*~ mia’s page ~*~\n\nYou’re visitor #004217! My mum needs the phone so I’ll make this quick.',
					await photo('modem')
				],
				{ position: 4 },
				{ surface: 'solid', color: '#281157', corners: 'square', space: 'compact' }
			);
			block(
				'buttons',
				[
					link('STAR CLUB', 'starclub'),
					link('luv mail', 'lovemail'),
					link('moon cat', 'mooncat'),
					link('meow!!', 'meow'),
					link('pixel den', 'pixels'),
					link('orbit', 'moon')
				],
				{},
				{ space: 'compact' }
			);
			block('divider', [], { pattern: 'stars', accent: true }, narrow);
			block(
				'now',
				[
					'12/08/04\nAdded a new cat cursor!! It only works on my brother’s computer.',
					'11/27/04\nThe fan club is now FOUR PEOPLE. Hi Jaz!'
				],
				{},
				narrow
			);
			block(
				'webring',
				[link('Pixel pets', 'pets'), link('The litter box', 'litter'), link('Jaz’s dolls', 'jaz')],
				{ title: '☆ Kitty ring ☆' },
				narrow
			);
			break;
		case 'pear':
			theme('red', sans, serif, 'light', 'neutral');
			strip(
				[
					'PULP   /   A QUARTERLY ON FOOD & LABOUR',
					'NO. 08   •   WINTER',
					'THE FRUIT ISSUE',
					'144 PAGES   /   £14'
				],
				'#f24b31'
			);
			block(
				'collage',
				[await photo('pear', true), 'PULP', 'The fruit\nissue', '08'],
				{
					paper: '#f8baca',
					ratio: 'wide',
					sheets: ['cover'],
					pieces: [
						layer('photo', 0, 500, 500, 1020),
						layer('type', 1, 248, 257, 1070),
						layer('type', 2, 217, 676, 495, 0, '#171515', 'Editorial'),
						layer('disc', -1, 884, 791, 156, 0, '#f8f2d1'),
						layer('type', 3, 884, 785, 638, -10)
					]
				},
				full
			);
			block(
				'quote',
				[
					'A pear is only ripe for the length of a lunch break.',
					'Mara Liu   /   On the packing line, p. 24'
				],
				{ font: 'serif', mark: false, align: 'left' },
				{ space: 'airy' }
			);
			block(
				'timeline',
				[
					'p. 12',
					'Second grade',
					'Lina Knox follows a bruised apple through the wholesale market.',
					'p. 46',
					'Night shift',
					'A photo essay from the blood orange harvest by Toni Rae.',
					'p. 90',
					'The last quince',
					'Seven recipes collected from a closing canteen.'
				],
				{},
				narrow
			);
			block(
				'hero',
				['Take a copy home.', '', action('Order issue 08', 'shop.pulp')],
				{ tone: 'clear', height: 'compact' },
				paper('#f8baca')
			);
			break;
		case 'press':
			theme('blue', serif, serif);
			block(
				'split',
				[
					'Held to light',
					'Mina Park’s notes on printing the garden in Prussian blue.',
					await photo('press')
				],
				{ shape: 'landscape', position: 4 },
				narrow
			);
			block('divider', [], { pattern: 'wave', accent: true }, narrow);
			sections.push(
				withSectionLook(
					withFeed(
						{
							id: 'journal',
							kind: 'container',
							preset: 'list',
							layout: { $type: 'page.atmo.layout#flow' }
						},
						{ sources: [{ kind: 'blog', count: 4 }], count: 4 }
					),
					narrow
				)
			);
			prose(
				'[Letters to Mina](https://letters.heldtolight.example/)   ·   [Subscribe by RSS](https://rss.heldtolight.example/)'
			);
			break;
	}
	const result = applyCalls(doc, diffCalls(doc, draft));
	if (result.failed) throw Error(`Invalid ${site} draft: ${JSON.stringify(result.failed.error)}`);
	if (!(await trialWriter().write(result.doc))) throw Error('Could not save isolated guest draft');
	return { sections: sections.length, files: draft.tasks.length };
}
