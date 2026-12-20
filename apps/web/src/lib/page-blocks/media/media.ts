import type { Leaf } from '#lib/page/types.ts';
import type { PageViewHost } from '#lib/page/context.ts';
import { imageSrc, safeHref, safeSrc } from '#lib/page/safe.ts';
import { readFrame, imageRatios } from '#lib/page/image-frame.ts';
export {
	layouts,
	sizes,
	shapes,
	speeds,
	preferences,
	justified,
	type Preferences
} from '#lib/page/media-layout.ts';

export function photo(leaf: Leaf, host: PageViewHost) {
	const data = leaf.item.cardData ?? {};
	const body = leaf.body.kind === 'image' ? leaf.body : null;
	const frame = readFrame(data);
	const src = body ? safeSrc(body.src) : imageSrc(data.image?.fullsize ?? data.image, host);
	return {
		id: leaf.id,
		src,
		frame,
		ratio: imageRatios[frame.ratio],
		invert: body?.invertInDark,
		alt: body?.alt ?? (typeof data.alt === 'string' ? data.alt : ''),
		caption: typeof data.label === 'string' ? data.label : '',
		href: safeHref(data.href)
	};
}
export type Photo = ReturnType<typeof photo>;

// Coalesce the last few cards into one stop when the rail can't align them at the start.
export function stops(offsets: number[], overflow: number) {
	const points: number[] = [];
	for (const x of offsets) {
		const left = Math.min(x, Math.max(0, overflow));
		if (!points.length || left - points[points.length - 1] > 1) points.push(left);
	}
	return points;
}
