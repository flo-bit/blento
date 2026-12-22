import { expect, type Page } from '@playwright/test';
import type { SectionKind } from '../../src/lib/page/sections.ts';

/** Exercise a saved section through the guest loader, not a retired picker shortcut. */
export async function savedSection(page: Page, kind: SectionKind) {
	await expect(page.locator('[data-guest-draft=saved]')).toBeAttached();
	await page.evaluate(async (kind) => {
		const path = '/src/lib/page-editor/guest.ts';
		const { readTrial, trialWriter } = await import(path);
		const saved = await readTrial();
		const doc = structuredClone(saved.doc);
		const grid = kind === 'canvas';
		doc.pages[0].value.sections.push({
			id: kind,
			kind: 'container',
			preset: kind,
			children: [],
			layout: grid
				? {
						$type: 'page.atmo.layout#grid',
						default: { columns: 8 },
						wide: { columns: 8 },
						rows: 'square'
					}
				: { $type: 'page.atmo.layout#flow' }
		});
		if (!(await trialWriter(saved).write(doc))) throw new Error('Legacy draft not written');
	}, kind);
	await page.reload();
	await expect(page.locator(`[data-section="${kind}"]`)).toBeVisible();
}
