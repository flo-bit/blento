import { expect, it } from 'vitest';
import { render } from 'svelte/server';
import { looksOf } from '../page/look.ts';
import { elements } from './registry.ts';
import { SOCIAL_PRESET } from '../page/social.ts';
import LookGlyph from './ui/LookGlyph.svelte';

it('draws every look, and tells the looks of one card type apart', () => {
	const types = elements.map(({ type }) =>
		type.type === SOCIAL_PRESET ? SOCIAL_PRESET : type.cardType
	);
	expect(types).toContain('text');
	for (const cardType of new Set(types)) {
		const drawn = looksOf(cardType)
			// Buttons are previewed as real buttons, not glyphs.
			.filter(() => cardType !== 'button')
			.map((choice) => render(LookGlyph, { props: { glyph: choice.glyph } }).body);
		for (const svg of drawn) expect(svg).toMatch(/<(rect|path|circle)/);
		expect(new Set(drawn).size, cardType).toBe(drawn.length);
	}
});
