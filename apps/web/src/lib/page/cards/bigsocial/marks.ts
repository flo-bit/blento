import { platformsData } from '../../platforms.ts';
import type { SocialLink } from '../../social.ts';

// Draw only local paths, even for an unrecognised key in a third-party record.
export function brand(platform: string) {
	return Object.hasOwn(platformsData, platform) ? platformsData[platform] : undefined;
}
export function markColor(platform: string, color?: string) {
	return color && /^[a-f\d]{6}$/i.test(color) ? color : (brand(platform)?.hex ?? '24242B');
}
export function foreground(hex: string, text = false) {
	const [r, g, b] = [0, 2, 4].map((i) => {
		const n = parseInt(hex.slice(i, i + 2), 16) / 255;
		return n <= 0.04045 ? n / 12.92 : ((n + 0.055) / 1.055) ** 2.4;
	});
	// Keep reverse white artwork down to 3:1. Captions need 4.5:1.
	return 0.2126 * r + 0.7152 * g + 0.0722 * b > (text ? 0.179 : 0.3) ? 'black' : 'white';
}
export function linkName(link: SocialLink) {
	const network = brand(link.platform)?.title;
	const title =
		link.title && link.title !== 'Link' && link.title !== network ? link.title : undefined;
	return [network, title || link.href].filter(Boolean).join(' · ');
}
