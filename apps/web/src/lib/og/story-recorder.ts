/** Test support: the real Story export on a recording canvas. Not part of the app. */
import { vi } from 'vitest';
import { storyImage } from '#lib/components/qr/story.ts';
import type { PublishedWebsite } from '#lib/components/qr/website.ts';

/** Runs the real Story export on a recording canvas, with a stubbed network. Returns the words drawn, the pictures drawn and every address requested. */
export async function recordStory(
	website: PublishedWebsite,
	/** Which addresses load. Everything by default. */
	serves: (url: string) => boolean = () => true
) {
	const words: string[] = [],
		pictures: string[] = [],
		scales: number[] = [],
		network: string[] = [];
	const ctx = new Proxy(
		{
			scale: (factor: number) => scales.push(factor),
			measureText: (text: string) => ({ width: text.length * 16 }),
			fillText: (text: string) => words.push(text),
			drawImage: (image: { name?: string }) => pictures.push(image.name ?? 'art'),
			createRadialGradient: () => ({ addColorStop() {} })
		} as Record<string | symbol, unknown>,
		{ get: (target, key) => target[key] ?? (() => {}) }
	);
	const element = {
		getContext: () => ctx,
		toBlob: (done: (blob: Blob) => void) => done(new Blob()),
		classList: { add() {}, contains: () => false },
		attachShadow: () => ({ append() {} }),
		remove() {},
		append() {}
	};
	vi.stubGlobal('document', {
		createElement: () => ({ ...element }),
		body: element,
		documentElement: element
	});
	vi.stubGlobal(
		'CSSStyleSheet',
		class {
			replaceSync() {}
		}
	);
	vi.stubGlobal(
		'Image',
		class {
			width = 256;
			height = 256;
			name = 'art';
			async decode() {}
		}
	);
	vi.stubGlobal('getComputedStyle', () => ({ getPropertyValue: () => '' }));
	vi.stubGlobal('location', { origin: 'https://atmo.page' });
	vi.stubGlobal('createImageBitmap', async (blob: Blob) => ({
		width: 400,
		height: 400,
		name: await blob.text(),
		close() {}
	}));
	vi.stubGlobal('fetch', async (url: string) => {
		network.push(String(url));
		return serves(String(url))
			? new Response(new Blob([String(url)], { type: 'image/jpeg' }))
			: new Response(null, { status: 404 });
	});
	try {
		await storyImage('https://sample.example/', website, new AbortController().signal);
		return { words, pictures, network, scales };
	} finally {
		vi.unstubAllGlobals();
	}
}
