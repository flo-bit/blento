/**
 * Render assets read from the installed packages, for Node (tests, local scripts, dev server).
 * The Worker build bundles the same files (`assets.server.ts`).
 */
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import type { FontId } from '@atmo-dev/kit/page-theme';
import { platformSvg } from '#lib/page/platforms.ts';
import type { RenderAssets } from './render.ts';
import type { ImageRef } from './card.ts';

const require = createRequire(import.meta.url);
const kit = createRequire(require.resolve('@atmo-dev/kit/theme.css'));

const FONT_FILES: Record<FontId, string> = {
	geist: '@fontsource-variable/geist/files/geist-latin-wght-normal.woff2',
	'geist-mono': '@fontsource-variable/geist-mono/files/geist-mono-latin-wght-normal.woff2',
	nunito: '@fontsource-variable/nunito/files/nunito-latin-wght-normal.woff2',
	'source-serif-4':
		'@fontsource-variable/source-serif-4/files/source-serif-4-latin-wght-normal.woff2'
};

export function localAssets(image: (cid: string) => Uint8Array | undefined): RenderAssets {
	return {
		wasm: readFileSync(require.resolve('@takumi-rs/wasm/takumi_wasm_bg.wasm')),
		async font(id: FontId | 'noto-sans', weight = 400) {
			if (id === 'noto-sans')
				return readFileSync(
					kit.resolve(
						`@atmo-dev/kit/og-render/fonts/NotoSans-${weight === 700 ? 'Bold' : 'Regular'}.ttf`
					)
				);
			return readFileSync(require.resolve(FONT_FILES[id]));
		},
		async image(ref: ImageRef) {
			return image(ref.cid);
		},
		icon: (platform) => platformSvg(platform)
	};
}
