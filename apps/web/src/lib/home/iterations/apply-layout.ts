import type { PageDocument } from '@atmo-dev/kit/page-editor/core';
import type { PageNode } from '@atmo-dev/kit/page';
import type { LayoutId } from './SwitcherLayouts.ts';

/** Once, on the fresh copy. Only ordinary editable properties go into the records. */
export function applyLayout(doc: PageDocument, layout: LayoutId) {
	const sections = doc.pages[0]?.value.sections as PageNode[] | undefined;
	if (!sections) return;
	if (layout === 'gallery' || layout === 'links') {
		const profile = sections.find(
			(section) => section.content?.$type === 'page.atmo.content#profile'
		);
		if (profile) {
			const style = { ...profile.style, hidePicture: true };
			profile.style = style;
		}
	}
}
