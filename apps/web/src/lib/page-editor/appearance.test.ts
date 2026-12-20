import { expect, it } from 'vitest';
import { blankDocument, toDraft } from '@atmo-dev/kit/page-editor/core';
import { resolveTheme } from '@atmo-dev/kit/page-theme';
import { mixName, setType, surprise } from './appearance.ts';
import { applyChoice, designs, readChoice, suggested } from './design/catalog.ts';

it('fine edits keep automatic color mode, legacy colors and unrelated fields intact', () => {
	const stored = {
		scheme: 'auto',
		accent: { r: 12, g: 34, b: 56 },
		future: { keep: true }
	};
	const current = readChoice(stored, true);
	const tweaks = {
		headingTracking: 'open',
		bodyLeading: 'compact',
		textMeasure: 'wide',
		buttonStyle: 'print',
		buttonRadius: 'full'
	} as const;
	const changed = applyChoice(stored, current, { ...current, tweaks });
	expect(changed).toEqual({ ...stored, ...tweaks });
	const reopened = readChoice(changed, false);
	const cleared = applyChoice(changed, reopened, {
		...reopened,
		tweaks: {
			headingTracking: 'auto',
			bodyLeading: 'auto',
			textMeasure: 'auto',
			buttonStyle: 'auto'
		}
	});
	expect(cleared).toEqual({ ...stored, buttonRadius: 'full' });
	expect(changed).toEqual({ ...stored, ...tweaks });
});

it('applies spacing overrides after the selected design and retains them on a palette edit', () => {
	const current = readChoice({}, false);
	const paperback = designs.find((design) => design.name === 'Paperback')!;
	const changed = applyChoice({}, current, {
		...suggested(paperback),
		tweaks: {
			headingTracking: 'auto',
			bodyLeading: 'airy',
			buttonRadius: 'sm',
			buttonStyle: 'outline'
		}
	});
	const reopened = readChoice(changed, false);
	const recolored = applyChoice(changed, reopened, { ...reopened, palette: 'Riviera' });
	expect(recolored).not.toHaveProperty('headingTracking');
	expect(recolored).toMatchObject({
		designName: 'Paperback',
		designPalette: { name: 'Riviera' },
		bodyLeading: 'airy',
		buttonRadius: 'sm',
		buttonStyle: 'outline'
	});
});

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
