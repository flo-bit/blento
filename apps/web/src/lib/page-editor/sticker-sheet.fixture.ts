import type { PageNode } from '@atmo-dev/kit/page';
import type { SectionLook } from '../page/section-look.ts';

// The standalone sheet saved by the former Personal starter.
export const legacySheet = {
	id: 'stickers',
	kind: 'container',
	preset: 'stickers',
	layout: { $type: 'page.atmo.layout#flow' },
	style: { section: { width: 'narrow' } },
	children: []
} satisfies Omit<PageNode, 'style'> & { style: { section: SectionLook } };
