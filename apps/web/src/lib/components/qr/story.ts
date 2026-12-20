import { isDid } from '@atcute/lexicons/syntax';
import { CDN_URL } from '#lib/atproto/settings.ts';
import type { PublishedWebsite } from './website.ts';

// Only the two image routes produced by loadView, for this DID. Never fetch the
// shared address, a draft blob, a redirect or an arbitrary og:image.
export function publishedImage({ did, image }: PublishedWebsite, origin: string) {
	if (!isDid(did) || did.includes('/')) return;
	const path = `/${did}/og.jpg`;
	if (!image) return origin + path;
	if (!URL.canParse(image)) return;
	const url = new URL(image);
	if (url.username || url.password || url.hash) return;
	if (url.origin === origin && url.pathname === path) return url.href;
	const prefix = `/img/feed_fullsize/plain/${did}/`;
	if (
		url.origin === new URL(CDN_URL).origin &&
		!url.search &&
		url.pathname.startsWith(prefix) &&
		/^b[a-z2-7]{20,100}@jpeg$/.test(url.pathname.slice(prefix.length))
	)
		return url.href;
}

async function preview(website: PublishedWebsite, signal: AbortSignal) {
	const src = publishedImage(website, location.origin);
	if (!src) return;
	const response = await fetch(src, {
		credentials: 'omit',
		redirect: 'error',
		referrerPolicy: 'no-referrer',
		signal: AbortSignal.any([signal, AbortSignal.timeout(6000)])
	});
	if (!response.ok) return;
	const blob = await response.blob();
	if (blob.size > 5_000_000 || !/^image\/(jpeg|png|webp)$/.test(blob.type)) return;
	return createImageBitmap(blob);
}

// Fit two lines without horizontally squashing long names or splitting emoji.
function lines(ctx: CanvasRenderingContext2D, text: string, size: number, font: string) {
	const chars = Array.from(text.trim().slice(0, 256).replace(/\s+/g, ' '));
	for (; ; size -= 4) {
		ctx.font = `${size}px ${font}`;
		const rows = [''];
		for (const char of chars) {
			const last = rows.length - 1;
			const next = rows[last] + char;
			if (ctx.measureText(next).width <= 920) rows[last] = next;
			else {
				const space = next.lastIndexOf(' ');
				if (space > 0) rows[last] = next.slice(0, space);
				rows.push(space > 0 ? next.slice(space + 1) : char);
			}
		}
		if (rows.length <= 2 || size <= 36) {
			if (rows.length > 2) rows[1] = Array.from(rows[1]).slice(0, -2).join('') + '…';
			return { size, rows: rows.slice(0, 2) };
		}
	}
}

/** A vertical print: a dusk sky, the published link card and a legible address. */
export async function storyImage(href: string, website: PublishedWebsite, signal: AbortSignal) {
	const canvas = document.createElement('canvas');
	canvas.width = 1080;
	canvas.height = 1920;
	const ctx = canvas.getContext('2d');
	if (!ctx) throw new Error('Canvas unavailable');
	const card = await preview(website, signal).catch(() => undefined);
	try {
		signal.throwIfAborted();
		const sky = ctx.createLinearGradient(0, 0, 360, 1920);
		sky.addColorStop(0, '#0f1028');
		sky.addColorStop(0.35, '#343068');
		sky.addColorStop(0.65, '#9977c2');
		sky.addColorStop(0.82, '#ffb49a');
		sky.addColorStop(1, '#ffe6d2');
		ctx.fillStyle = sky;
		ctx.fillRect(0, 0, 1080, 1920);
		const glow = ctx.createRadialGradient(840, 1030, 0, 840, 1030, 900);
		glow.addColorStop(0, '#ffd1bd');
		glow.addColorStop(1, '#e890eb00');
		ctx.fillStyle = glow;
		ctx.fillRect(0, 0, 1080, 1920);
		for (let i = 0; i < 200; i++) {
			ctx.fillStyle = `rgba(255,255,255,${0.1 + (i % 8) * 0.1})`;
			ctx.beginPath();
			ctx.arc((i * 331) % 1080, (i * i * 19) % 1301, i % 7 === 0 ? 2 : 1, 0, 2 * Math.PI);
			ctx.fill();
		}
		ctx.fillStyle = '#fff9ed';
		ctx.textAlign = 'center';
		const url = new URL(href);
		const label = (url.host + url.pathname).replace(/\/$/, '');
		const name =
			website.title?.trim() ||
			(url.pathname === '/' ? url.hostname.split('.')[0] : url.pathname.split('/').pop()!);
		const title = lines(ctx, name, 104, 'Georgia, serif');
		title.rows.forEach((row, i) =>
			ctx.fillText(row, 540, 595 - (title.rows.length - 1 - i) * title.size * 1.1)
		);

		if (card) {
			const scale = Math.min(940 / card.width, 620 / card.height);
			const width = card.width * scale,
				height = card.height * scale;
			const x = 540 - width / 2,
				y = 980 - height / 2;
			ctx.save();
			ctx.beginPath();
			ctx.roundRect(x, y, width, height, 36);
			ctx.shadowColor = '#1b11345c';
			ctx.shadowBlur = 70;
			ctx.shadowOffsetY = 32;
			ctx.fill();
			ctx.shadowColor = 'transparent';
			ctx.clip();
			ctx.drawImage(card, x, y, width, height);
			ctx.restore();
		} else {
			// The card service may be offline or still rendering after publish.
			ctx.beginPath();
			ctx.arc(540, 980, 184, 0, Math.PI * 2);
			ctx.fill();
			ctx.strokeStyle = '#fff9edaa';
			ctx.lineWidth = 3;
			ctx.beginPath();
			ctx.ellipse(540, 980, 410, 94, -0.36, 0, Math.PI * 2);
			ctx.stroke();
		}
		const address = lines(ctx, label, 46, 'system-ui, sans-serif');
		ctx.fillStyle = '#241c3d';
		address.rows.forEach((row, i) => ctx.fillText(row, 540, 1460 + i * 58));
		return await new Promise<Blob>((resolve, reject) =>
			canvas.toBlob(
				(blob) => (blob ? resolve(blob) : reject(new Error('Export failed'))),
				'image/png'
			)
		);
	} finally {
		card?.close();
	}
}
