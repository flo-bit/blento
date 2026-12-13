/**
 * What the parity checks read from a loaded page: how to load it so it settles, the visual
 * snapshot (positions, sizes and computed styles of every card and the profile), the content
 * snapshot (cards, text, link targets, image sources, embeds, list items, order and grouping) and
 * the full-page screenshot. Shared by `live-parity.ts` and `archive.ts`, so an archive holds the
 * same data a live run compares.
 */
import type { Page } from 'playwright';

export interface View {
	/** `desktop-light`, `phone-dark`, … */
	name: string;
	width: number;
	height: number;
	scheme: 'light' | 'dark';
}

/** One load per width; dark mode is switched in place through `prefers-color-scheme`. */
export const WIDTHS = [
	{ name: 'desktop', width: 1440, height: 900 },
	{ name: 'phone', width: 390, height: 844 }
] as const;

export function viewsFor(fast: boolean) {
	return fast
		? [{ ...WIDTHS[0], schemes: ['light'] as const }]
		: WIDTHS.map((width) => ({ ...width, schemes: ['light', 'dark'] as const }));
}

/** Screenshots are cut at this height; the DOM comparison still covers the whole page. */
export const MAX_SHOT_HEIGHT = 12000;

// --- Load ----------------------------------------------------------------------------------------

/** Loads a page and lets it settle: network idle, every image scrolled into view and loaded. */
export async function load(page: Page, url: string): Promise<{ status: number; html: string }> {
	const response = await page.goto(url, { waitUntil: 'load', timeout: 60_000 });
	const html = (await response?.text().catch(() => '')) ?? '';
	await page.waitForLoadState('networkidle', { timeout: 8000 }).catch(() => {});
	await page.addStyleTag({
		content:
			'*,*::before,*::after{animation:none!important;transition:none!important;caret-color:transparent!important}' +
			'video,canvas,iframe,.maplibregl-map{visibility:hidden!important}'
	});
	await page.evaluate(async () => {
		for (let y = 0; y < document.documentElement.scrollHeight; y += 700) {
			scrollTo(0, y);
			await new Promise((done) => setTimeout(done, 50));
		}
		scrollTo(0, 0);
		await Promise.race([
			Promise.all(
				[...document.images].map((image) =>
					image.complete ? undefined : new Promise((done) => (image.onload = image.onerror = done))
				)
			),
			new Promise((done) => setTimeout(done, 5000))
		]);
	});
	await page.waitForLoadState('networkidle', { timeout: 3000 }).catch(() => {});
	await page.waitForTimeout(500);
	return { status: response?.status() ?? 0, html };
}

/** Switches a loaded page to another colour scheme and waits for the app to follow. */
export async function switchScheme(page: Page, scheme: 'light' | 'dark') {
	await page.emulateMedia({ colorScheme: scheme });
	await page
		.waitForFunction(
			(dark) => document.documentElement.classList.contains('dark') === dark,
			scheme === 'dark',
			{ timeout: 3000 }
		)
		.catch(() => {});
	await page.waitForTimeout(400);
}

export async function shoot(page: Page): Promise<Buffer> {
	for (let attempt = 0; ; attempt++) {
		try {
			await page.bringToFront();
			const height = await page.evaluate(() => document.documentElement.scrollHeight);
			const width = page.viewportSize()!.width;
			return await page.screenshot({
				fullPage: true,
				clip: { x: 0, y: 0, width, height: Math.min(height, MAX_SHOT_HEIGHT) },
				timeout: 30_000
			});
		} catch (error) {
			if (attempt === 2) throw error;
			await page.waitForTimeout(1500);
		}
	}
}

// --- Visual snapshot -----------------------------------------------------------------------------

export const PROPS = [
	'display',
	'position',
	'color',
	'background-color',
	'font-family',
	'font-size',
	'font-weight',
	'line-height',
	'text-align',
	'border-radius',
	'border-top-width',
	'border-top-color',
	'box-shadow',
	'opacity',
	'padding-top',
	'padding-left',
	'overflow-x',
	'object-fit',
	'rotate'
];
/** The fields of an element line: `tag|WxH|<PROPS…>`. */
export const FIELDS = ['tag', 'size', ...PROPS];

export interface CardSnap {
	rect: number[];
	text: string;
	elements: string[];
	/** Accepted-change rule ids whose selector matches an element, by element index. */
	marks?: Record<number, string[]>;
}
export interface VisualSnapshot {
	status: number;
	title: string;
	height: number;
	empty: boolean;
	cards: Record<string, CardSnap>;
	profile: string[];
	profileMarks?: Record<number, string[]>;
	htmlClass: string;
	body: string;
	/** Rule ids whose selector matches anything on the page. */
	pageMarks?: string[];
	/** Page rectangles of the elements each rule's selector matches. */
	markRects?: Record<string, number[][]>;
	/** Page rectangles of images from third-party hosts. */
	thirdParty?: number[][];
	errors: string[];
}

/** A selector to mark in the snapshot, so a finding on a matching element can be accepted. */
export interface Mark {
	id: string;
	selector: string;
}

export async function visualSnapshot(
	page: Page,
	marks: Mark[] = []
): Promise<Omit<VisualSnapshot, 'status' | 'errors'>> {
	return page.evaluate(
		({ props, marks }) => {
			const matched = marks.map((mark) => {
				try {
					return { id: mark.id, set: new Set(document.querySelectorAll(mark.selector)) };
				} catch {
					return { id: mark.id, set: new Set<Element>() };
				}
			});
			const describe = (el: Element) => {
				const style = getComputedStyle(el);
				const rect = el.getBoundingClientRect();
				return [
					el.tagName.toLowerCase(),
					`${Math.round(rect.width)}x${Math.round(rect.height)}`,
					...props.map((prop) => style.getPropertyValue(prop))
				].join('|');
			};
			// An element is marked by a rule when it or an ancestor matches the rule's selector.
			const markMap = (elements: Element[]) => {
				const out: Record<number, string[]> = {};
				elements.forEach((el, index) => {
					const ids = matched
						.filter((mark) => [...mark.set].some((hit) => hit.contains(el)))
						.map((mark) => mark.id);
					if (ids.length) out[index] = ids;
				});
				return Object.keys(out).length ? out : undefined;
			};
			const cards: Record<
				string,
				{ rect: number[]; text: string; elements: string[]; marks?: Record<number, string[]> }
			> = {};
			for (const card of document.querySelectorAll<HTMLElement>('.card[id]')) {
				const rect = card.getBoundingClientRect();
				const elements = [card, ...card.querySelectorAll('*')].filter(
					(el) => !el.closest('svg') || el.tagName === 'svg'
				);
				cards[card.id] = {
					rect: [rect.x, rect.y + scrollY, rect.width, rect.height].map(Math.round),
					text: (card.innerText ?? '').replace(/\s+/g, ' ').trim().slice(0, 300),
					elements: elements.map(describe),
					marks: markMap(elements)
				};
			}
			const profileRoot = document.querySelector('div:has(> div > div.text-4xl.font-bold)');
			const profile = profileRoot ? [profileRoot, ...profileRoot.querySelectorAll('*')] : [];
			return {
				title: document.title,
				height: document.documentElement.scrollHeight,
				empty: /No blento yet/i.test(document.body.innerText),
				cards,
				profile: profile.map(describe),
				profileMarks: markMap(profile),
				htmlClass: [...document.documentElement.classList].sort().join(' '),
				body: describe(document.body),
				pageMarks: matched.filter((mark) => mark.set.size).map((mark) => mark.id),
				// Images from third parties (favicons, link previews): their pixels can change between
				// two loads; the elements' size and place are still compared.
				thirdParty: [...document.images]
					.filter((img) => {
						try {
							const host = new URL(img.currentSrc || img.src).host;
							return (
								host !== location.host && host !== 'cdn.bsky.app' && !img.src.startsWith('data:')
							);
						} catch {
							return false;
						}
					})
					.map((img) => {
						const rect = img.getBoundingClientRect();
						return [rect.x, rect.y + scrollY, rect.width, rect.height].map(Math.round);
					}),
				markRects: Object.fromEntries(
					matched
						.filter((mark) => mark.set.size)
						.map((mark) => [
							mark.id,
							[...mark.set].map((el) => {
								const rect = el.getBoundingClientRect();
								return [rect.x, rect.y + scrollY, rect.width, rect.height].map(Math.round);
							})
						])
				)
			};
		},
		{ props: PROPS, marks }
	);
}

// --- Content snapshot ----------------------------------------------------------------------------

/** One card (or, on a page.atmo site, one leaf of a section) and what it carries. */
export interface ContentItem {
	id: string;
	/** Index of the section (grid or flow) the item is in, in document order. */
	group: number;
	/** Position on the page, for the reading order: [top, left]. */
	at: [number, number];
	/** The first 4,000 characters of the text. */
	text: string;
	/** Length and FNV-1a hash of the whole text, so a change past 4,000 characters shows. */
	textLength?: number;
	textHash?: string;
	/** Absolute URLs as the browser resolved them; normalised when compared. */
	links: string[];
	images: string[];
	embeds: string[];
	/** List entries (`li`, `[role=listitem]`). */
	items: number;
}
export interface ContentSnapshot {
	status: number;
	url: string;
	title: string;
	empty: boolean;
	items: ContentItem[];
	profile: { text: string; links: string[]; images: string[] };
	/** Links outside the items, the profile and the footer: navigation. */
	chrome: string[];
	/** The "made with blento · Imprint · Privacy" footer, wherever it is drawn. */
	footer: { text: string; links: string[] }[];
	/** Images that failed to load (`FAILED_IMAGES`): the render asked for them, the network did not deliver. */
	failedImages?: string[];
}

/**
 * Init script: remembers every image that fails to load, also when the card then removes it (cover
 * art, for one, is swapped for a placeholder on error).
 */
export const FAILED_IMAGES = `globalThis.__failedImages = new Set();
addEventListener('error', (event) => {
	if (event.target instanceof HTMLImageElement) globalThis.__failedImages.add(event.target.src);
}, true);`;

export async function contentSnapshot(
	page: Page
): Promise<Omit<ContentSnapshot, 'status' | 'url'>> {
	return page.evaluate(() => {
		const clean = (text: string | undefined) => (text ?? '').replace(/\s+/g, ' ').trim();
		const fnv = (text: string) => {
			let hash = 0x811c9dc5;
			for (let i = 0; i < text.length; i++) {
				hash ^= text.charCodeAt(i);
				hash = Math.imul(hash, 0x01000193) >>> 0;
			}
			return hash.toString(16);
		};
		// The text nodes, joined: independent of CSS (text-transform, hidden overflow, line breaks)
		// and of block or inline markup, so only a change of words counts.
		const textOf = (root: Element) => {
			const parts: string[] = [];
			const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
			for (let node = walker.nextNode(); node; node = walker.nextNode()) {
				if (node.parentElement?.closest('style, script, noscript, template')) continue;
				parts.push(node.nodeValue ?? '');
			}
			return clean(parts.join(' '));
		};
		const urlsOf = (root: Element) => {
			const links = [...root.querySelectorAll<HTMLAnchorElement>('a[href]')].map((a) => a.href);
			if (root instanceof HTMLAnchorElement && root.href) links.unshift(root.href);
			const images: string[] = [];
			for (const img of root.querySelectorAll<HTMLImageElement>('img')) {
				// The attribute, not `currentSrc`: an https page upgrades `http:` images on its own.
				const src = img.getAttribute('src') ? img.src : img.currentSrc;
				if (src) images.push(src);
			}
			for (const image of root.querySelectorAll('image')) {
				const href = image.getAttribute('href') ?? image.getAttribute('xlink:href');
				if (href) images.push(new URL(href, location.href).href);
			}
			for (const el of [root, ...root.querySelectorAll<HTMLElement>('[style*="background"]')]) {
				const match = /url\(["']?([^"')]+)["']?\)/.exec((el as HTMLElement).style?.backgroundImage);
				if (match) images.push(new URL(match[1], location.href).href);
			}
			const embeds: string[] = [];
			for (const el of root.querySelectorAll<HTMLIFrameElement | HTMLMediaElement>(
				'iframe[src], video[src], audio[src], video source[src], audio source[src]'
			)) {
				embeds.push(new URL(el.getAttribute('src')!, location.href).href);
			}
			return { links, images, embeds };
		};

		const profileRoot = document.querySelector('div:has(> div > div.text-4xl.font-bold)');
		// Items: the cards; on a page.atmo site also the leaves of flow sections (links, text…).
		const site = document.querySelector('[data-atmo-site]');
		const all = new Set<Element>(document.querySelectorAll('.card[id]'));
		if (site) {
			const ids = [...site.querySelectorAll('[id]')].filter(
				(el) =>
					!el.closest('svg') &&
					!el.parentElement?.closest('.card') &&
					!all.has(el) &&
					!el.querySelector('.card[id]')
			);
			for (const el of ids) {
				if (
					!ids.some((other) => other !== el && el.contains(other)) &&
					!el.closest('nav') &&
					!profileRoot?.contains(el)
				)
					all.add(el);
			}
		}
		const items = [...all].filter(
			(el) => ![...all].some((other) => other !== el && other.contains(el))
		);
		// Sections: the nearest ancestor with an id (page.atmo) or the legacy grid container.
		const groups: Element[] = [];
		const groupOf = (el: Element) => {
			let parent = el.parentElement;
			while (parent && parent !== document.body) {
				if (parent.id || parent.classList.contains('@container/grid')) break;
				parent = parent.parentElement;
			}
			const group = parent ?? document.body;
			if (!groups.includes(group)) groups.push(group);
			return groups.indexOf(group);
		};
		// The footer ("made with blento", Imprint, Privacy): the largest element around the imprint
		// link with no other links and no cards in it.
		const footerLink = (a: HTMLAnchorElement) =>
			/\/(imprint|privacy)$|^https:\/\/(blento\.app|atmo\.page)\/?$/.test(a.href);
		const footers = [
			...new Set(
				[...document.querySelectorAll<HTMLAnchorElement>('a[href$="/imprint"]')].map((a) => {
					let el: Element = a.parentElement!;
					while (
						el.parentElement &&
						el.parentElement !== document.body &&
						!el.parentElement.querySelector('.card') &&
						[...el.parentElement.querySelectorAll<HTMLAnchorElement>('a[href]')].every(footerLink)
					)
						el = el.parentElement;
					return el;
				})
			)
		];
		const inFooter = (el: Element) => footers.some((footer) => footer.contains(el));
		const out = items.map((el) => {
			const rect = el.getBoundingClientRect();
			return {
				id: el.id,
				group: groupOf(el),
				at: [Math.round(rect.y + scrollY), Math.round(rect.x)] as [number, number],
				...((full: string) => ({
					text: full.slice(0, 4000),
					textLength: full.length,
					textHash: fnv(full)
				}))(textOf(el)),
				...urlsOf(el),
				items: el.querySelectorAll('li, [role=listitem]').length
			};
		});
		// Groups in document order, so the numbers match between two renders.
		const order = groups
			.map((group, index) => ({ group, index }))
			.sort((a, b) =>
				a.group.compareDocumentPosition(b.group) & Node.DOCUMENT_POSITION_FOLLOWING ? -1 : 1
			)
			.map((entry) => entry.index);
		for (const item of out) item.group = order.indexOf(item.group);
		const inside = (el: Element) =>
			items.some((item) => item.contains(el)) || !!profileRoot?.contains(el) || inFooter(el);
		const chrome = [...document.querySelectorAll<HTMLAnchorElement>('a[href]')]
			.filter((a) => !inside(a))
			.map((a) => a.href);
		const footer = footers.map((el) => ({
			text: textOf(el),
			links: [...el.querySelectorAll<HTMLAnchorElement>('a[href]')].map((a) => a.href)
		}));
		let profile = { text: '', links: [] as string[], images: [] as string[] };
		if (profileRoot) {
			let text = textOf(profileRoot);
			for (const entry of footer) if (entry.text) text = clean(text.replace(entry.text, ' '));
			const urls = urlsOf(profileRoot);
			const footerLinks = new Set(
				footers.flatMap((el) => [...el.querySelectorAll<HTMLAnchorElement>('a[href]')])
			);
			const links = [...profileRoot.querySelectorAll<HTMLAnchorElement>('a[href]')]
				.filter((a) => !footerLinks.has(a))
				.map((a) => a.href);
			profile = { text, links, images: urls.images };
		}
		return {
			title: document.title,
			empty: /No blento yet/i.test(document.body.innerText),
			items: out,
			profile,
			chrome,
			footer,
			failedImages: [...((globalThis as { __failedImages?: Set<string> }).__failedImages ?? [])]
		};
	});
}
