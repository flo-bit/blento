import { expect, it } from 'vitest';
import { blankDocument, toDraft } from '@atmo-dev/kit/page-editor/core';
import { resolveTheme } from '@atmo-dev/kit/page-theme';
import { mixName, setType, surprise } from './appearance.ts';

it('reshuffles both accent and headline without changing the rest of the site', () => {
	const draft = toDraft(blankDocument('did:plc:example', 'home'));
	const other = {
		scheme: 'dark',
		density: 'compact',
		surface: 'flat',
		buttonRadius: 'sm',
		future: { keep: true }
	};
	draft.site.value.theme = { ...other };
	draft.site.value.name = 'Paper boat';
	const pages = structuredClone(draft.pages);
	setType(draft, 'textMeasure', 'narrow');
	setType(draft, 'bodyLeading', 'airy');
	setType(draft, 'textMeasure', 'auto');
	setType(draft, 'bodyLeading', 'not-an-option');
	expect(draft.site.value.theme).toEqual({ ...other, bodyLeading: 'airy' });
	const current = () => resolveTheme(draft.site.value.theme as Record<string, unknown>);
	for (let i = 0; i < 10; i++) {
		const before = current();
		surprise(draft);
		const after = current();
		expect(after.accent.name).not.toBe(before.accent.name);
		expect(after.headingFont.id).not.toBe(before.headingFont.id);
		expect(mixName(after)).toBeTruthy();
		expect(draft.site.value.theme).toMatchObject({ ...other, bodyLeading: 'airy' });
	}
	expect(draft.site.value.name).toBe('Paper boat');
	expect(draft.pages).toEqual(pages);
});
