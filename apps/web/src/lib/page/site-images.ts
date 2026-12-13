import { isImageBlob } from '@atmo-dev/kit/page';

// The native site icon is also the portrait used throughout the document.
// A theme override changes the browser tab only, never the portrait or its crop.
export type SiteImage = 'icon' | 'favicon' | 'openGraphImage';
export const siteImages: SiteImage[] = ['icon', 'favicon', 'openGraphImage'];
export function siteImage(site: unknown, key: SiteImage) {
	const record = site as
		| {
				theme?: { favicon?: { image?: unknown } };
				icon?: { image?: unknown };
				openGraphImage?: { image?: unknown };
		  }
		| undefined;
	const image = (key === 'favicon' ? record?.theme?.favicon : record?.[key])?.image;
	return isImageBlob(image) && image.size > 0 && /^b[a-z2-7]{20,100}$/.test(image.ref.$link)
		? image
		: undefined;
}
