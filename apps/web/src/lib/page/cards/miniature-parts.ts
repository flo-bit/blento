/** Small, fixed-position marks inside a clipped miniature cell. Both outputs
 * use these proportions and the same reduced copy. Coordinates are local. */
import type { Box } from '../miniature.ts';
import type { ImageFrame } from '../image-frame.ts';
import type { Art } from './miniature-art.ts';
import type { MiniCard } from './miniature.ts';
import { foreground } from './bigsocial/marks.ts';

type Palette = { panel: string; ink: string; accent: string; onAccent: string; dark: boolean };
export type Part = Box &
	(
		| { kind: 'rect'; fill: string; radius: number; opacity: number }
		| { kind: 'image'; cid: string; frame?: ImageFrame }
		| { kind: 'art'; art: Art; cid: string; light: boolean }
		| { kind: 'icon'; platform: string; color: '#ffffff' | '#000000' }
		| {
				kind: 'line';
				text: string;
				size: number;
				color: string;
				bold: boolean;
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

export function miniParts(card: MiniCard, w: number, h: number, theme: Palette) {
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
		const size = Math.min(22, edge * 0.125, w * 0.075);
		if (!text || size < 12 || text.length * size * 0.62 > w - size * 2.7) return;
		const width = (text.length * 0.62 + 1.2) * size;
		rect(
			map ? '#ffffff' : '#ffffffe6',
			{ x: size * 0.55, y: size * 0.55, w: width, h: size * 1.65 },
			map ? size : 0
		);
		line(text, size, size * 1.375, '#171717', true, 'center', 1, size * 0.55, width);
	};
	if (card.surface !== 'transparent') rect(fill);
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
		case 'photo':
			if (card.image) parts.push({ kind: 'image', ...all, cid: card.image.cid, frame: card.frame });
			else rect(theme.ink, all, 0, 0.1);
			label(card.label);
			break;
		case 'map': {
			if (card.image) {
				parts.push({ kind: 'image', ...all, cid: card.image.cid });
				const size = Math.min(13, w / 18, h / 8);
				rect('#ffffffed', { x: w - size * 11, y: h - size * 1.5, w: size * 11, h: size * 1.5 });
				line(
					'© OpenStreetMap',
					size,
					h - size * 0.75,
					'#171717',
					false,
					'center',
					1,
					w - size * 11,
					size * 11
				);
			} else art(card.watercolor ? 'wash' : 'map');
			const r = edge * 0.057;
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
			const center = h * (zone ? 0.43 : 0.5);
			if (stacked) {
				const size = Math.min(w * 0.64, h * (zone ? 0.4 : 0.46));
				line('10', size, center - size * 0.48);
				line('10', size, center + size * 0.48, ink, true, 'center', 0.62);
			} else line('10:10', Math.min(h * 0.55, w * 0.29), center);
			if (zone)
				line(card.zone, Math.min(edge * 0.105, w / (card.zone.length * 0.7)), h * 0.9, ink, false);
			break;
		}
		case 'button': {
			const size = Math.min(
				h * 0.37,
				w * 0.15,
				Math.max(w * 0.05, w / (Math.max(1, card.text.length) * 0.72))
			);
			if (card.filled)
				rect(theme.ink, { x: w * 0.06, y: h / 2 - size * 0.92, w: w * 0.88, h: size * 1.84 });
			line(
				wrap(card.text, Math.floor((w * 1.42) / size), 1)[0],
				size,
				h / 2,
				card.filled ? theme.panel : ink,
				true,
				'center',
				1,
				w * 0.07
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
