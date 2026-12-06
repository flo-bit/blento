/**
 * Runs in the page: what a visitor sees of the theme, as plain numbers. The same function reads
 * today's app and the harness page, so both sides are measured the same way.
 */
export interface Probe {
	page: Record<string, string>;
	avatar?: Record<string, string>;
	cards: Record<string, Record<string, string>>;
	/** Boxes with a background or border inside a card (icon tile, button), keyed by card and size. */
	boxes: Record<string, Record<string, string>>;
	/** Styles of every piece of text, keyed by where it is and what it says. */
	texts: Record<string, Record<string, string>>;
}

export function probe(): Probe {
	const holder = document.createElement('i');
	document.body.append(holder);
	const cache = new Map<string, string>();
	/** Any CSS colour as sRGB 0–255 with two decimals, plus alpha. */
	const color = (value: string): string => {
		const cached = cache.get(value);
		if (cached) return cached;
		holder.style.color = `color-mix(in srgb, ${value}, ${value})`;
		const numbers = (getComputedStyle(holder).color.match(/-?[\d.]+(e-?\d+)?/g) ?? []).map(Number);
		const [r, g, b] = numbers.slice(0, 3).map((v) => Math.round(v * 255 * 100) / 100);
		const a = Math.round((numbers[3] ?? 1) * 1000) / 1000;
		const out = a === 0 ? 'transparent' : `${r} ${g} ${b}${a === 1 ? '' : ` / ${a}`}`;
		cache.set(value, out);
		return out;
	};
	const px = (value: number) => String(Math.round(value * 100) / 100);
	const box = (element: Element) => {
		const rect = element.getBoundingClientRect();
		return {
			x: px(rect.x + scrollX),
			y: px(rect.y + scrollY),
			width: px(rect.width),
			height: px(rect.height)
		};
	};
	const border = (style: CSSStyleDeclaration) =>
		parseFloat(style.borderTopWidth) > 0 && style.borderTopStyle !== 'none'
			? `${style.borderTopWidth} ${color(style.borderTopColor)}`
			: 'none';
	const text = (style: CSSStyleDeclaration) => ({
		color: color(style.color),
		size: style.fontSize,
		lineHeight: style.lineHeight,
		weight: style.fontWeight,
		family: style.fontFamily
	});

	const body = getComputedStyle(document.body);
	const result: Probe = {
		page: {
			scheme: getComputedStyle(document.documentElement).colorScheme,
			background: color(body.backgroundColor),
			...text(body)
		},
		cards: {},
		boxes: {},
		texts: {}
	};

	/** The radius as drawn: never more than half the box. */
	const radius = (element: Element, style: CSSStyleDeclaration) => {
		const rect = element.getBoundingClientRect();
		return px(Math.min(parseFloat(style.borderTopLeftRadius), rect.width / 2, rect.height / 2));
	};

	const avatar = document.querySelector('[data-avatar], .not-prose.rounded-full.isolate');
	if (avatar) {
		const style = getComputedStyle(avatar);
		const { width, height } = box(avatar);
		result.avatar = { width, height, radius: radius(avatar, style), border: border(style) };
	}

	for (const card of document.querySelectorAll('.card[id]')) {
		const style = getComputedStyle(card);
		const inner = card.firstElementChild ? getComputedStyle(card.firstElementChild) : style;
		// Position inside the grid: where the grid starts depends on the profile above it.
		const grid = card.parentElement!.parentElement!.getBoundingClientRect();
		const rect = card.getBoundingClientRect();
		result.cards[card.id] = {
			x: px(rect.x - grid.x),
			y: px(rect.y - grid.y),
			width: px(rect.width),
			height: px(rect.height),
			gridX: px(grid.x),
			gridWidth: px(grid.width),
			background: color(style.backgroundColor),
			radius: radius(card, style),
			innerRadius: radius(card.firstElementChild ?? card, inner),
			shadow:
				style.boxShadow === 'none'
					? 'none'
					: style.boxShadow.replace(/^(rgba\(0, 0, 0, 0\) 0px 0px 0px 0px(, )?)+$/, 'none'),
			border: border(style),
			text: color(inner.color)
		};
	}

	for (const element of document.querySelectorAll('.card[id] *:not(img, svg, svg *)')) {
		const style = getComputedStyle(element);
		const background = color(style.backgroundColor);
		if (background === 'transparent' && border(style) === 'none') continue;
		const rect = element.getBoundingClientRect();
		if (!rect.width || !rect.height) continue;
		const key = `${element.closest('.card[id]')!.id}: ${px(rect.width)}x${px(rect.height)}`;
		result.boxes[key] ??= { background, border: border(style), radius: radius(element, style) };
	}

	const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
	for (let node = walker.nextNode(); node; node = walker.nextNode()) {
		const content = node.textContent?.replace(/\s+/g, ' ').trim();
		const parent = node.parentElement;
		if (
			!content ||
			!parent ||
			parent.closest('script, style, noscript, [data-probe-skip], .sr-only')
		) {
			continue;
		}
		const style = getComputedStyle(parent);
		if (style.display === 'none' || style.visibility === 'hidden') continue;
		if (!parent.getClientRects().length) continue;
		const card = parent.closest('.card[id]');
		const key = `${card ? card.id : 'page'}: ${content.slice(0, 60)}`;
		result.texts[key] ??= text(style);
	}
	holder.remove();
	return result;
}
