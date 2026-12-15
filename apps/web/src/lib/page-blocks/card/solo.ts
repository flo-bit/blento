import type { PageNode } from '@atmo-dev/kit/page';
import { blockOptions } from '#lib/page/blocks.ts';
import { AUTO, explicitLook, inheritedLook, readLook } from '#lib/page/look.ts';
import { isSocialGroup } from '#lib/page/social.ts';
import { kindOf } from '#lib/page-editor/document.ts';
import type { EditorState } from '#lib/page-editor/editor.svelte.ts';
import { appearance, boxedType } from './model.ts';

/** The card of a Card section, and whether it is drawn as a sized card (as `boxed` decides). */
export function soloCard(ed: EditorState, node: PageNode) {
	const section = ed.find(node.id)?.parent;
	if (!section || kindOf(section) !== 'card') return;
	const type = ed.cardFeed(node) || isSocialGroup(node) ? undefined : ed.typeOf(node)?.cardType;
	if (!type) return { section, boxed: false };
	const look =
		explicitLook(node.style) === undefined
			? inheritedLook(
					type,
					{ page: ed.page.value.theme, site: ed.doc.site.value.theme },
					type === 'link' ? ed.settingsOf(node).href : undefined,
					node.style
				)
			: readLook(type, node.style);
	const sized = !!appearance(blockOptions(section)).height;
	return { section, boxed: boxedType(type, look !== AUTO, sized) };
}
