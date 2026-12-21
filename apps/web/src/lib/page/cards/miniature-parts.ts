/** Small, fixed-position marks inside a clipped miniature cell. Both outputs
 * use these proportions and the same reduced copy. Coordinates are local. */
import type { Box } from '../miniature.ts';
import type { ImageFrame } from '../image-frame.ts';
import type { Art } from './miniature-art.ts';
import type { MiniFinish } from './miniature-style.ts';
import type { MiniCard } from './miniature.ts';
import { foreground } from './bigsocial/marks.ts';

type Palette = {
	paper: string;
	panel: string;
	ink: string;
	accent: string;
	onAccent: string;
	dark: boolean;
	finish: MiniFinish;
	scrapbook?: boolean;
	secondary: string;
};
export type Part = Box &
	(
		| { kind: 'rect'; fill: string; radius: number; opacity: number }
		| { kind: 'image'; cid: string; frame?: ImageFrame; contain?: boolean }
		| { kind: 'art'; art: Art; cid: string; light: boolean }
		| { kind: 'icon'; platform: string; color: '#ffffff' | '#000000' }
		| {
				kind: 'line';
				text: string;
				size: number;
				color: string;
				bold: boolean;
				body: boolean;
				align: 'left' | 'center' | 'right';
				opacity: number;
		  }
	);

function wrap(text: string, count: number, limit: number) {
	const lines: string[] = [];
	const rest = Array.from(text);
	while (rest.length && lines.length < limit) {
		const end = rest.length <= count ? rest.length : rest.slice(0, count + 1).lastIndexOf(' ');
		lines.push(
			rest
				.splice(0, end > 0 ? end : count)
				.join('')
				.trim()
		);
		if (rest[0] === ' ') rest.shift();
	}
	if (rest.length)
		lines[limit - 1] =
			Array.from(lines[limit - 1])
				.slice(0, count - 1)
				.join('') + '…';
	return lines;
}

export function miniParts(
	card: MiniCard,
	w: number,
	h: number,
	theme: Palette,
	scale = 1,
	radius = 0,
	border = 0
) {
	const { finish } = theme;
	const accent = card.surface === 'accent';
	const fill = card.tint?.fill ?? (accent ? theme.accent : theme.panel);
	const ink = card.tint?.ink ?? (accent ? theme.onAccent : theme.ink);
	const parts: Part[] = [];
	const all = { x: 0, y: 0, w, h };
	const edge = Math.min(w, h);
	const rect = (fill: string, box: Box = all, radius = 0, opacity = 1) =>
		parts.push({ kind: 'rect', fill, ...box, radius, opacity });
	const line = (
		text: string,
		size: number,
		y: number,
		color = ink,
		bold = true,
		align: 'left' | 'center' | 'right' = 'center',
		opacity = 1,
		x = 0,
		width = w - x * 2
	) => {
		if (text)
			parts.push({
				kind: 'line',
				text,
				x,
				y: y - size * 0.6,
				w: width,
				h: size * 1.2,
				size,
				color,
				bold,
				body: !bold || card.kind === 'clock' || card.kind === 'photo' || card.kind === 'map',
				align,
				opacity
			});
	};
	const art = (art: Art, cid = '') =>
		parts.push({
			kind: 'art',
			...all,
			art,
			cid,
			light: accent ? ink === '#ffffff' || ink === 'white' : theme.dark
		});
	const label = (text: string, map = false) => {
		const size = Math.min(22, Math.max(15, (map ? 14 : 16) * scale), edge * 0.125, w * 0.075);
		if (!text || size < 12 || text.length * size * 0.62 > w - size * 2.7) return;
		const width = (text.length * 0.6 + 1.2) * size;
		const inset = Math.max(size * 0.55, radius * 0.28 + border);
		if (inset * 2 + width > w) return;
		rect(
			map ? '#ffffffed' : finish.labelBg,
			{ x: inset, y: inset, w: width, h: size * 1.85 },
			map ? size : Math.min(size, finish.labelRadius * scale)
		);
		line(
			text,
			size,
			inset + size * 0.925,
			map ? '#171717' : finish.labelText,
			true,
			'center',
			1,
			inset,
			width
		);
	};
	if (card.surface !== 'transparent') {
		rect(fill);
		// These marks belong to the paper, not the contents of a photo or map.
		if (card.kind !== 'photo' && card.kind !== 'map' && card.kind !== 'social' && scale > 0) {
			const unit = Math.min(scale, edge / 40);
			const start = Math.max(radius, border + 12 * unit);
			if (finish.marks === 'ticks') {
				const stroke = Math.max(1, unit);
				for (let i = 0; i < 96 && start + i * unit * 6 < w - start; i++)
					rect(ink, { x: start + i * unit * 6, y: border, w: stroke, h: unit * (i % 4 ? 3 : 7) });
				const corner = Math.max(radius * 0.4, border + 5 * unit);
				rect(ink, { x: corner, y: h - corner - stroke, w: 10 * unit, h: stroke });
				rect(ink, { x: corner, y: h - corner - 10 * unit, w: stroke, h: 10 * unit });
			} else if (finish.marks === 'leader') {
				rect(ink, {
					x: Math.max(radius, finish.padding * unit),
					y: border,
					w: Math.min(w * 0.4, 32 * unit),
					h: 4 * unit
				});
			}
		}
	}
	switch (card.kind) {
		case 'social': {
			const size = edge * 0.5;
			rect(`#${card.hex}`);
			parts.push({
				kind: 'icon',
				platform: card.platform,
				color: foreground(card.hex) === 'white' ? '#ffffff' : '#000000',
				x: (w - size) / 2,
				y: (h - size) / 2,
				w: size,
				h: size
			});
			break;
		}
		case 'link': {
			const title = card.title || card.host;
			if (card.image) parts.push({ kind: 'image', ...all, cid: card.image.cid, frame: card.frame });
			if (!title) break;
			const size = Math.min(32, h * 0.145, w * 0.115, w / (Math.min(title.length, 23) * 0.635));
			const caption = card.image ? h - size * 0.98 : h / 2;
			if (card.image) rect(fill, { x: 0, y: h - size * 1.96, w, h: size * 1.96 });
			line(wrap(title, 23, 1)[0], size, caption, ink, true, 'center', 1, w * 0.04);
			break;
		}
		case 'photo': {
			if (card.image)
				parts.push({
					kind: 'image',
					...all,
					cid: card.image.cid,
					frame: card.frame,
					contain: card.contain
				});
			else rect(theme.ink, all, 0, 0.1);
			if (card.surface !== 'transparent' && theme.scrapbook) {
				const mount = Math.min(w * 0.03, 7 * scale, h / 4);
				rect(fill, { x: 0, y: 0, w, h: mount });
				rect(fill, { x: 0, y: h - 2 * mount, w, h: mount * 2 });
				rect(fill, { x: 0, y: 0, w: mount, h });
				rect(fill, { x: w - mount, y: 0, w: mount, h });
				const tape = Math.min(w * 0.34, 110 * scale);
				rect(theme.secondary, { x: (w - tape) / 2, y: 0, w: tape, h: mount * 2 }, 0, 0.65);
			}
			label(card.label);
			if (card.caption) {
				const size = Math.min(32, edge * 0.105);
				rect('#00000088', { x: 0, y: h - 2 * size, w, h: 2 * size });
				line(
					wrap(card.caption, Math.floor((w * 1.4) / size), 1)[0],
					size,
					h - size,
					'#ffffff',
					false,
					'left',
					1,
					size * 0.6
				);
			}
			break;
		}
		case 'player': {
			const play = (cx: number, cy: number, r: number, youtube = false) => {
				const wide = youtube ? r * 1.42 : r;
				rect(
					youtube ? '#ff0033' : '#ffffff',
					{ x: cx - wide, y: cy - r, w: 2 * wide, h: 2 * r },
					youtube ? r * 0.5 : r
				);
				parts.push({
					kind: 'art',
					art: 'play',
					light: youtube,
					cid: '',
					x: cx - r * 0.57,
					y: cy - r * 0.57,
					w: r * 1.14,
					h: r * 1.14
				});
			};
			if (card.face === 'video' || (card.face === 'artwork' && card.image)) {
				rect('#18181b');
				if (card.image) parts.push({ kind: 'image', ...all, cid: card.image.cid });
				play(
					w / 2,
					h * (card.title?.length ? 0.43 : 0.5),
					edge * 0.16,
					card.provider === 'YouTube'
				);
				if (card.title) {
					const size = Math.min(35, edge * 0.14, w * 0.085);
					if (card.image) rect('#00000099', { x: 0, y: h - 2 * size, w, h: 2 * size });
					line(
						wrap(card.title, Math.floor((w * 1.4) / size), 1)[0],
						size,
						h - size * 1.1,
						'#ffffff',
						true,
						'center',
						1,
						w * 0.05
					);
				}
				break;
			}
			const wide = w >= h * 1.42;
			const pad = edge * 0.075;
			const sleeve = wide ? Math.min(h - 2 * pad, w * 0.4) : Math.min(w - 2 * pad, h * 0.53);
			const cover = {
				x: wide ? pad : (w - sleeve) / 2,
				y: wide ? (h - sleeve) / 2 : pad,
				w: sleeve,
				h: sleeve
			};
			if (card.image) parts.push({ kind: 'image', ...cover, cid: card.image.cid });
			else {
				rect(ink, cover, sleeve * 0.04, 0.09);
				parts.push({ kind: 'art', art: 'disc', light: true, cid: '', ...cover });
			}
			const transport = card.face === 'album' && edge > 170 && (wide || h >= w * 1.35);
			if (transport && !card.image) {
				const r = sleeve * 0.16;
				rect(
					theme.accent,
					{ x: cover.x + sleeve / 2 - r, y: cover.y + sleeve / 2 - r, w: 2 * r, h: 2 * r },
					r
				);
			} else if (!transport) play(cover.x + sleeve * 0.5, cover.y + sleeve * 0.5, sleeve * 0.165);
			const x = wide ? cover.x + sleeve + pad : pad;
			const width = w - x - pad;
			const controls = transport ? edge * 0.19 : 0;
			const center = (h + (wide ? 0 : pad + sleeve) - controls) / 2;
			const title = card.title || card.edition || card.provider;
			const size = Math.min(
				wide ? (h - controls) * 0.23 : (h - controls) * 0.105,
				width * 0.19,
				(width * 1.6) / Math.min(16, title.length),
				wide ? 58 : 70
			);
			const align = wide ? 'left' : 'center';
			const subtitle = card.artist || (title !== card.provider ? card.provider : '');
			const info = card.artist && `${card.provider}   ${card.edition}`;
			if (info)
				line(
					info,
					Math.min(size * 0.48, width / 12),
					center - size * 1.1,
					ink,
					false,
					align,
					0.84,
					x,
					width
				);
			line(
				wrap(title, Math.max(3, Math.floor((width * 1.65) / size)), 1)[0],
				size,
				center - (info ? 0 : subtitle ? size * 0.36 : 0),
				ink,
				true,
				align,
				1,
				x,
				width
			);
			if (subtitle)
				line(
					subtitle,
					size * 0.54,
					center + size * (info ? 1 : 0.62),
					ink,
					false,
					align,
					0.84,
					x,
					width
				);
			if (transport) {
				const r = controls * 0.36,
					cy = h - pad - r;
				rect(ink, { x, y: cy - r, w: r * 2, h: r * 2 }, r);
				parts.push({
					kind: 'art',
					art: 'play',
					light: !theme.dark,
					cid: '',
					x: x + r * 0.43,
					y: cy - r * 0.57,
					w: r * 1.14,
					h: r * 1.14
				});
				rect(ink, { x: x + r * 3, y: cy - r * 0.1, w: width - r * 3, h: r * 0.2 }, r, 0.25);
			}
			break;
		}
		case 'map': {
			if (card.image) {
				parts.push({ kind: 'image', ...all, cid: card.image.cid });
				const inset = Math.min(edge * 0.15, Math.max(radius * 0.3, border + 4 * scale));
				const size = Math.min(14, (w - inset * 2) / 14, h / 10);
				const width = 14 * size;
				const x = w - width - inset;
				const y = h - size * 2.8 - inset;
				rect('#ffffffed', { x, y, w: width, h: size * 2.8 }, size * 0.55);
				line('© OpenMapTiles', size, y + size * 0.8, '#171717', false, 'center', 1, x, width);
				line('© OpenStreetMap (ODbL)', size, y + size * 2, '#171717', false, 'center', 1, x, width);
			} else art(card.watercolor ? 'wash' : 'map');
			const r = Math.min(edge * 0.07, Math.max(10, scale * 10));
			for (const [radius, color] of [
				[r, '#ffffff'],
				[r * 0.77, theme.accent]
			] as const)
				rect(color, { x: w / 2 - radius, y: h / 2 - radius, w: radius * 2, h: radius * 2 }, radius);
			label(card.label, true);
			break;
		}
		case 'drawing':
			art('drawing', card.cid);
			break;
		case 'clock': {
			// The conventional watch face, not the server's or visitor's current time.
			if (card.face === 'analog') {
				art('analog');
				break;
			}
			const stacked = card.face === 'stacked';
			const zone = card.zone && edge >= 115;
			const top =
				finish.marks && card.surface !== 'transparent' ? Math.min(h * 0.12, border + 8 * scale) : 0;
			const center = top + (h - top) * (zone ? 0.43 : 0.5);
			if (stacked) {
				const size = Math.min(w * 0.64, (h - top) * (zone ? 0.4 : 0.46));
				line('10', size, center - size * 0.48);
				line('10', size, center + size * 0.48, ink, true, 'center', 0.62);
			} else line('10:10', Math.min(h * 0.55, w * 0.29), center);
			if (zone)
				line(card.zone, Math.min(edge * 0.105, w / (card.zone.length * 0.7)), h * 0.9, ink, false);
			break;
		}
		case 'button': {
			if (!card.text) break;
			const arrow = card.filled && card.external && w >= 165 * scale && h >= 50 * scale;
			const size = Math.min(
				h * 0.29,
				w * 0.15,
				w / (Math.min(24, Math.max(1, card.text.length)) * 0.7 + (arrow ? 3 : 2))
			);
			const text = wrap(card.text, 24, 1)[0];
			const gap = arrow ? size * 1.35 : 0;
			const width = Math.min(w * 0.9, gap + (text.length * 0.58 + 2.2) * size);
			if (card.filled)
				rect(
					theme.ink,
					{ x: (w - width) / 2, y: h / 2 - size * 1.12, w: width, h: size * 2.24 },
					Math.min(size * 1.12, finish.buttonRadius * scale)
				);
			if (arrow)
				parts.push({
					kind: 'art',
					art: 'arrow',
					cid: '',
					light: !theme.dark,
					x: (w - width) / 2 + size * 0.75,
					y: (h - size) / 2,
					w: size,
					h: size
				});
			line(
				text,
				size,
				h / 2,
				card.filled ? theme.paper : ink,
				true,
				'center',
				1,
				(w - width) / 2 + gap,
				width - gap
			);
			break;
		}
		case 'text':
		case 'fallback': {
			if (!card.text) {
				for (const [i, width] of [0.65, 0.44, 0.54].entries())
					rect(
						ink,
						{ x: w * 0.16, y: h * 0.34 + i * edge * 0.13, w: w * width, h: edge * 0.06 },
						edge * 0.03,
						0.3
					);
				break;
			}
			if (card.kind === 'fallback' && !card.text.includes(' ')) {
				line(
					card.text,
					Math.min(32, h * 0.25, w / (card.text.length * 0.72)),
					h / 2,
					ink,
					true,
					'center',
					1,
					w * 0.05
				);
				break;
			}
			const heading = card.kind === 'text' && card.heading;
			// A long heading gets a third line rather than two oversized fragments.
			const size = Math.min(
				heading ? 48 : 32,
				w * (heading ? 0.135 : 0.11),
				h * (heading && card.text.length > 40 ? 0.24 : 0.35)
			);
			const rows = wrap(
				card.text,
				Math.max(2, Math.floor((w * 1.36) / size)),
				Math.max(1, Math.min(heading ? 3 : 5, Math.floor((h * 0.72) / size)))
			);
			const vertical = card.kind === 'text' ? card.vertical : 'center';
			const offset = h - rows.length * size * 1.15;
			const top =
				vertical === 'top'
					? edge * 0.08
					: vertical === 'bottom'
						? offset - edge * 0.08
						: offset / 2;
			rows.forEach((text, i) =>
				line(
					text,
					size,
					top + (i + 0.5) * size * 1.15,
					ink,
					heading,
					card.kind === 'text' ? card.align : 'center',
					1,
					w * 0.06
				)
			);
			break;
		}
	}
	return parts;
}
