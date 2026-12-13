import { ITEM } from './records.ts';

// Kit keys options by canonical URI and requires a CID even for local artwork.
// This reserved namespace and the empty byte string's CID are UI-only: never pin them.
export const localPrefix = `at://did:web:starter.invalid/${ITEM}/`;
const empty = 'bafkreihdwdcefgh4dqkjv67uzcmw7ojee6xedzdetojuzjevtenxquvyku';
const designs = [
	['💖', 'Sparkling heart', 'love pink'],
	['🪩', 'Disco ball', 'dance party silver'],
	['🌼', 'Daisy', 'yellow flower blossom'],
	['🦋', 'Butterfly', 'blue wings'],
	['🍒', 'Cherries', 'red fruit'],
	['✨', 'Sparkles', 'stars magic glitter'],
	['🥹', 'Happy tears', 'smile crying face'],
	['🎀', 'Ribbon', 'pink bow'],
	['🪐', 'Saturn', 'planet space'],
	['🍓', 'Strawberry', 'red fruit'],
	['🐸', 'Frog', 'green face'],
	['🌈', 'Rainbow', 'pride sky'],
	['🔥', 'Fire', 'hot flame'],
	['🐚', 'Seashell', 'beach ocean shell'],
	['🍄', 'Mushroom', 'forest toadstool'],
	['😻', 'Heart eyes cat', 'love kitten face'],
	['⚡', 'Lightning', 'bolt electric yellow'],
	['👻', 'Ghost', 'spooky halloween'],
	['🌷', 'Tulip', 'flower pink spring'],
	['🫶', 'Heart hands', 'love']
].map(([emoji, name, tags]) => ({
	emoji,
	name,
	tags,
	uri: localPrefix + name.replaceAll(' ', '-')
}));

function cutout(emoji: string, size: number) {
	const glyph = document.createElement('canvas');
	glyph.width = glyph.height = size;
	const ink = glyph.getContext('2d')!;
	ink.font = `${size * 0.74}px "Apple Color Emoji", "Segoe UI Emoji", "Noto Color Emoji", sans-serif`;
	const m = ink.measureText(emoji);
	ink.fillText(
		emoji,
		(size + m.actualBoundingBoxLeft - m.actualBoundingBoxRight) / 2,
		(size + m.actualBoundingBoxAscent - m.actualBoundingBoxDescent) / 2
	);
	const canvas = glyph.cloneNode() as HTMLCanvasElement;
	const ctx = canvas.getContext('2d')!;
	// Dilate the actual alpha mask: strokeText cannot outline color emoji fonts.
	for (let i = 0; i < 32; i++) {
		const angle = (i * Math.PI) / 16;
		ctx.drawImage(glyph, Math.cos(angle) * size * 0.038, Math.sin(angle) * size * 0.038);
	}
	ctx.globalCompositeOperation = 'source-in';
	ctx.fillStyle = 'white';
	ctx.fillRect(0, 0, size, size);
	ctx.globalCompositeOperation = 'source-over';
	ctx.drawImage(glyph, 0, 0);
	return canvas;
}

const previews = new Map<string, string>();
export function starters(query: string) {
	return designs
		.filter(({ emoji, name, tags }) =>
			`${emoji} ${name} ${tags}`.toLowerCase().includes(query.toLowerCase())
		)
		.map(({ emoji, name, uri }) => {
			const previewUrl = previews.get(uri) ?? cutout(emoji, 128).toDataURL();
			previews.set(uri, previewUrl);
			return {
				uri,
				cid: empty,
				name,
				alt: name,
				sticker: { cid: empty, mimeType: 'image/png' as const },
				previewUrl
			};
		});
}

export function chooseStarter(uri: string, onfile: (file: File) => void) {
	const design = designs.find((item) => item.uri === uri);
	if (design) chooseDrawing(cutout(design.emoji, 512), design.name, onfile);
}

export function chooseDrawing(
	canvas: HTMLCanvasElement,
	name: string,
	onfile: (file: File) => void
) {
	canvas.toBlob((blob) => {
		if (blob) onfile(new File([blob], `${name}.png`, { type: 'image/png' }));
	});
}
