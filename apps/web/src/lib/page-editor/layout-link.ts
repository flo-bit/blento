import * as TID from '@atcute/tid';
import type { PageNode } from '@atmo-dev/kit/page';
import {
	blankSection,
	profileNode,
	coreCardType,
	newCardNode,
	startSite,
	addPage,
	uniquePath,
	setColor,
	setScheme,
	setPreset
} from '@atmo-dev/kit/page-editor/core';
import { patchBlock, isBlock } from '../page/blocks.ts';
import { withSectionLook } from '../page/section-look.ts';
import { readLayout } from '../page/layout-link.ts';
import { inheritHeader, startMenu } from './header.ts';
import type { EditorState } from './editor.svelte.ts';

/** A per-page appearance preference, independent of anyone who receives a link. */
export function shareLayout(ed: EditorState, on: boolean) {
	return ed.edit((draft) => {
		const page = draft.pages.find((page) => page.rkey === ed.open)!;
		const theme = {
			...(page.value.theme as Record<string, unknown> | undefined),
			shareLayout: on ? true : undefined
		};
		if (!on) delete theme.shareLayout;
		if (Object.keys(theme).length) page.value.theme = theme;
		else delete page.value.theme;
	});
}

/** A gift creates a new, editable page. Nothing from the sender becomes a record or a task. */
export function useLayout(ed: EditorState, code: string) {
	const layout = readLayout(code);
	if (!layout) return false;
	const fresh = ed.blank;
	const key = fresh ? ed.open : TID.now();
	let serial = 0;
	const sections: PageNode[] = layout.profile ? [profileNode(layout.profile) as PageNode] : [];
	for (const part of layout.parts) {
		const kind = part.kind;
		const id = `section-${++serial}`;
		const node = blankSection(isBlock(kind) ? 'links' : kind, id);
		if (isBlock(kind)) {
			node.preset = kind;
			delete node.style;
		}
		if (part.cards?.length) {
			node.children = [];
			for (const slot of part.cards) {
				const placed = kind === 'grid' && slot.small && slot.wide;
				if (kind === 'grid' && !placed) continue;
				const made = newCardNode(
					coreCardType(slot.heading ? 'section' : 'text')!,
					{ text: '' },
					{
						id: `slot-${++serial}`,
						did: ed.did,
						page: key,
						color: slot.color,
						...(placed
							? {
									placement: {
										$type: 'page.atmo.placement#gridCell',
										default: slot.small,
										wide: slot.wide
									} as PageNode['placement']
								}
							: {})
					}
				);
				if ('error' in made) return false;
				if (slot.align || slot.size)
					made.node.style = {
						...made.node.style,
						...(slot.align && { align: slot.align }),
						...(slot.size && { textSize: slot.size })
					} as PageNode['style'];
				node.children.push(made.node);
			}
		}
		const styled = Object.keys(part.options).length ? patchBlock(node, part.options) : node;
		sections.push(withSectionLook(styled, part.frame ?? {}));
	}
	const done = ed.edit((draft) => {
		if (fresh) {
			startSite(draft, 'sections');
			if (layout.preset) setPreset(draft, layout.preset);
			if (layout.accent) setColor(draft, 'accent', layout.accent);
			if (layout.base) setColor(draft, 'base', layout.base);
			if (layout.scheme) setScheme(draft, layout.scheme);
			draft.site.value.theme = {
				...(draft.site.value.theme as Record<string, unknown>),
				...layout.design
			};
		} else {
			startMenu(ed, draft);
			addPage(
				draft,
				{ title: 'New page', path: uniquePath(draft, '/new-page'), kind: 'sections' },
				key
			);
		}
		const page = draft.pages.find((page) => page.rkey === key)!;
		page.value.sections = sections;
		// An existing site keeps its navigation visible and its own header choices.
		if (fresh && layout.header) page.value.theme = { header: layout.header };
		if (!fresh) inheritHeader(draft, page);
	});
	if (!done) return false;
	ed.openPage(key);
	ed.setSeveral(layout.parts.length > 1);
	return true;
}
