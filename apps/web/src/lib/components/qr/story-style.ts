import type { ThemeView } from '#lib/page/types.ts';
import { miniFinish, pixels as px } from '#lib/page/cards/miniature-style.ts';
import { siteTheme } from '#lib/atmo/theme.ts';

// Resolve the published variables, including page overrides, on their own. Never
// sample the live editor, which can have a completely different draft design.
export function storyStyle(theme: ThemeView = siteTheme({})) {
	const host = document.createElement('div');
	host.hidden = true;
	const root = host.attachShadow({ mode: 'closed' });
	const page = document.createElement('div');
	const sheet = new CSSStyleSheet();
	sheet.replaceSync(theme.css.replaceAll(':root', '.page'));
	root.adoptedStyleSheets = [sheet];
	page.className = 'page';
	if (
		theme.scheme === 'dark' ||
		(!theme.scheme && document.documentElement.classList.contains('dark'))
	)
		page.classList.add('dark');
	root.append(page);
	document.body.append(host);
	try {
		const style = getComputedStyle(page);
		const get = (name: string) => style.getPropertyValue(`--${name}`).trim();
		const { 'data-texture': texture, 'data-shadow': shadow, 'data-rule': rule } = theme.attributes;
		const ink = get('theme-text');
		const secondary = get('design-secondary') || get('accent-500');
		return {
			dark: page.classList.contains('dark'),
			paper: get('theme-page-bg'),
			onAccent: get('design-on') || get('theme-card-accent-text'),
			gridMargin: px(get('theme-card-margin')),
			gridRadius: px(get('theme-card-radius')),
			avatarRound: px(get('theme-avatar-radius')) > 0,
			rule,
			ink,
			scrapbook:
				theme.attributes['data-card-theme'] === 'Scrapbook' &&
				theme.attributes['data-surface'] === 'elevated' &&
				shadow === 'lift',
			accent: get('design-accent') || get('accent-500'),
			secondary,
			finish: miniFinish({
				ink,
				secondary,
				outline: theme.attributes['data-outline'],
				rule,
				texture,
				buttonRadius: get('theme-button-radius'),
				labelRadius: get('theme-label-radius'),
				labelBg: get('theme-label-bg'),
				labelText: get('theme-label-text'),
				padding: get('theme-card-padding')
			}),
			panel: get('design-panel') || get('theme-card-bg'),
			heading: `${get('design-slant') || 'normal'} ${get('theme-heading-weight') || 700}`,
			titleFont: get('theme-font-heading'),
			bodyFont: get('theme-font-body'),
			casing: get('design-case'),
			radius: Math.min(60, 2 * px(get('theme-card-radius'))),
			border:
				theme.attributes['data-surface'] === 'flat' ? 0 : 2 * px(get('theme-card-border-width')),
			texture,
			shadow
		};
	} finally {
		host.remove();
	}
}

export type StoryStyle = ReturnType<typeof storyStyle>;

export function paper(ctx: CanvasRenderingContext2D, style: StoryStyle) {
	ctx.fillStyle = style.paper;
	ctx.fillRect(0, 0, 1080, 1920);
	const { texture, ink, accent, secondary } = style;
	if (!texture) return;
	ctx.save();
	ctx.globalAlpha = 0.1;
	ctx.fillStyle = ink;
	if (texture === 'glow') {
		for (const [x, y, color] of [
			[810, 100, accent],
			[0, 1080, secondary]
		] as const) {
			const glow = ctx.createRadialGradient(x, y, 0, x, y, 850);
			glow.addColorStop(0, color);
			glow.addColorStop(1, 'transparent');
			ctx.globalAlpha = 0.22;
			ctx.fillStyle = glow;
			ctx.fillRect(0, 0, 1080, 1920);
		}
	} else if (texture === 'grain') {
		// A small repeatable paper grain instead of one random operation per output pixel.
		const tile = document.createElement('canvas');
		tile.width = tile.height = 180;
		const brush = tile.getContext('2d')!;
		brush.fillStyle = ink;
		let seed = 1;
		for (let i = 0; i < 180 * 180; i++) {
			seed = (seed * 16807) % 2147483647;
			brush.globalAlpha = seed / 2147483647;
			brush.fillRect(i % 180, Math.floor(i / 180), 1, 1);
		}
		ctx.globalAlpha = 0.075;
		ctx.fillStyle = ctx.createPattern(tile, 'repeat')!;
		ctx.fillRect(0, 0, 1080, 1920);
	} else if (texture === 'dots') {
		for (let y = 0; y < 1920; y += 40)
			for (let x = 0; x < 1080; x += 40) {
				ctx.beginPath();
				ctx.arc(x, y, 3, 0, Math.PI * 2);
				ctx.fill();
			}
	} else {
		for (let y = 0; y < 1920; y += texture === 'grid' ? 60 : 10) ctx.fillRect(0, y, 1080, 2);
		if (texture === 'grid') for (let x = 0; x < 1080; x += 60) ctx.fillRect(x, 0, 2, 1920);
	}
	ctx.restore();
}
