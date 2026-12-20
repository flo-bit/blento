// Self-contained, one job, no connections. Same Takumi renderer and fonts as the app.
import { renderPreviews } from '#lib/og/preview.ts';
import { platformSvg } from '#lib/page/platforms.ts';
import wasm from '@takumi-rs/wasm/takumi_wasm_bg.wasm?url&inline';
import geist from '@fontsource-variable/geist/files/geist-latin-wght-normal.woff2?url&inline';
import mono from '@fontsource-variable/geist-mono/files/geist-mono-latin-wght-normal.woff2?url&inline';
import nunito from '@fontsource-variable/nunito/files/nunito-latin-wght-normal.woff2?url&inline';
import serif from '@fontsource-variable/source-serif-4/files/source-serif-4-latin-wght-normal.woff2?url&inline';
import regular from '@atmo-dev/kit/og-render/fonts/NotoSans-Regular.ttf?url&inline';
import bold from '@atmo-dev/kit/og-render/fonts/NotoSans-Bold.ttf?url&inline';

const bytes = (data: string) => Uint8Array.from(atob(data.split(',')[1]), (c) => c.charCodeAt(0));
const fonts = { geist, 'geist-mono': mono, nunito, 'source-serif-4': serif };
self.onmessage = async ({ data: { source, single, blobs } }) => {
	try {
		const result = await renderPreviews(
			source,
			{
				wasm: bytes(wasm),
				font: async (id, weight) =>
					bytes(id === 'noto-sans' ? (weight === 700 ? bold : regular) : fonts[id]),
				image: async ({ cid }) => blobs.get(cid),
				icon: platformSvg
			},
			single
		);
		self.postMessage(result);
	} catch (error) {
		console.error(error);
		self.postMessage(null);
	}
};
