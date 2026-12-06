import { describe, expect, it } from 'vitest';
import { palette, toColor } from '@blento/atmo-page';
import { nodeColor, resolveTheme } from './theme.ts';

const classic = {
	preset: 'classic-1',
	scheme: 'auto',
	accent: toColor('sky'),
	base: toColor('zinc'),
	bodyFont: { generic: 'sans' },
	headingFont: { generic: 'sans' },
	cardRadius: 'xl',
	buttonRadius: 'xl',
	surface: 'flat',
	density: 'normal'
};

describe('resolveTheme', () => {
	it("is only two class names for today's look", () => {
		expect(resolveTheme(classic)).toEqual({
			accent: 'sky',
			base: 'zinc',
			scheme: undefined,
			style: ''
		});
	});

	it('knows every palette name the migration writes', () => {
		for (const name of Object.keys(palette)) {
			const theme = resolveTheme({ accent: toColor(name), base: toColor(name) });
			expect(theme.accent === name || theme.base === name, name).toBe(true);
		}
	});

	it('derives a ramp for a colour without a name', () => {
		const theme = resolveTheme({ ...classic, accent: toColor('#2157a4') });
		expect(theme.accent).toBeUndefined();
		expect(theme.style).toContain('--accent-500:color-mix(in oklch,rgb(33 87 164),white 0%);');
		expect(theme.style).toContain('--accent-950:');
		expect(theme.base).toBe('zinc');
	});

	it('lets a page replace single fields', () => {
		const theme = resolveTheme(classic, { accent: toColor('rose'), scheme: 'dark' });
		expect(theme).toMatchObject({ accent: 'rose', base: 'zinc', scheme: 'dark' });
	});

	it('falls back to the defaults for unknown values and never emits them', () => {
		const theme = resolveTheme({
			scheme: 'sepia',
			accent: { r: 'x' },
			cardRadius: 'url(evil)',
			bodyFont: { generic: '</style>' },
			surface: 'glass'
		});
		expect(theme).toEqual({ accent: 'pink', base: 'stone', scheme: undefined, style: '' });
	});
});

describe('nodeColor', () => {
	it('uses the palette class, else inline variables', () => {
		expect(nodeColor(toColor('teal'))).toEqual({ name: 'teal' });
		expect(nodeColor({ r: 1, g: 2, b: 3 }).style).toContain('rgb(1 2 3)');
		expect(nodeColor({ r: 1, g: 2, b: 300 })).toEqual({});
		expect(nodeColor(undefined)).toEqual({});
	});
});
