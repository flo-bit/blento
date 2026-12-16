import { render } from 'svelte/server';
import { expect, it, vi } from 'vitest';
import { designs, suggested } from '#lib/page-editor/design/catalog.ts';
import Preview from './Preview.svelte';

vi.mock('$app/state', () => ({ page: { url: new URL('https://atmo.page/'), data: {} } }));

it.each([
	['mosaic', 'opening', '500cqw', '112.5cqw'],
	['strip', 'masthead', '50cqw', '12.5cqw']
] as const)('%s: the first HTML has room for phone and wide cards', (layout, id, phone, wide) => {
	const { head } = render(Preview, { props: { layout, choice: suggested(designs[0]) } });
	const room = `[data-atmo-site='home-preview'] [id='preview-${id}'] > div:last-child`;
	expect(head).toContain(`\n${room} {height: ${phone} !important;}`);
	expect(head).toContain(
		`@container grid (width >= 42rem) {${room} {height: ${wide} !important;}}`
	);
});

it('leaves the Canvas board and pages without cards alone', () => {
	for (const layout of ['canvas', 'carousel', 'gallery'] as const)
		expect(
			render(Preview, { props: { layout, choice: suggested(designs[0]) } }).head
		).not.toContain('> div:last-child {height');
});
