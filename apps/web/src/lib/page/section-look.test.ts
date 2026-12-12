import { expect, it } from 'vitest';
import type { PageNode } from '@atmo-dev/kit/page';
import { publicLook, sectionLook, withSectionLook, snapGap } from './section-look.ts';

const node: PageNode = { id: 'notes', kind: 'container' };
const read = (section: Record<string, unknown>) => sectionLook({ style: { section } });
it('allows only bounded integer gaps and recognized tokens', () => {
	for (const gapBefore of [-17, 161, 0.5, NaN, '16px', null])
		expect(read({ gapBefore })).toEqual({});
	for (const gapBefore of [-16, 0, 160]) expect(read({ gapBefore })).toEqual({ gapBefore });
	expect(
		read({
			texture: 'url(bad)',
			surface: 'loader',
			color: '#abcdef;',
			headingTracking: ['tight'],
			bodyLeading: 1,
			textMeasure: '0',
			buttonStyle: 'print'
		})
	).toEqual({});
	expect(withSectionLook(node, { gapBefore: 1.75 })).toBe(node);
	expect(snapGap(-50, false)).toBe(0);
	expect(snapGap(-44, true)).toBe(-16);
	expect(snapGap(170, false)).toBe(160);
	expect(snapGap(34, false)).toBe(32);
});
it('round trips the visual choices without exporting private names or dropping unknown fields', () => {
	const fields = {
		surface: 'dusk',
		texture: 'grid',
		gapBefore: -8,
		headingTracking: 'open',
		bodyLeading: 'airy',
		textMeasure: 'narrow'
	} as const;
	const source = {
		...node,
		style: { section: { name: 'Draft name', hidden: true, future: { version: 1 } } }
	} as PageNode;
	const painted = withSectionLook(source, fields);
	expect(publicLook(sectionLook(painted))).toEqual(fields);
	const clear = withSectionLook(painted, {
		surface: undefined,
		texture: undefined,
		gapBefore: undefined,
		headingTracking: undefined,
		bodyLeading: undefined,
		textMeasure: undefined
	});
	expect(clear).toEqual(source);
	expect(publicLook(sectionLook(clear))).toBeUndefined();
});
