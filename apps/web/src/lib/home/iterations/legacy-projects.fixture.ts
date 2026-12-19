/** Old Projects drafts keep their linked covers, navigation and per-page uploads. */
import type { PageNode } from '@atmo-dev/kit/page';
import {
	addPage,
	pageUri,
	setTitle,
	toDraft,
	toggleNavigation,
	type PageDocument
} from '@atmo-dev/kit/page-editor/core';
import * as TID from '@atcute/tid';
import { patchBlock } from '#lib/page/blocks.ts';
import { inheritHeader } from '#lib/page-editor/header.ts';

export const projectPages = [
	{ slug: 'toucan', title: 'Toucan', cover: 'preview-toucan' },
	{ slug: 'shoal', title: 'Against the tide', cover: 'preview-shoal' },
	{ slug: 'beetle', title: 'Fold line', cover: 'preview-beetle' }
];

export function legacyProjects(doc: PageDocument) {
	const draft = toDraft(doc);
	draft.site.value.theme = {
		...doc.site.value.theme,
		menuHeader: { layout: 'bar', separate: true }
	};
	const home = draft.pages[0];
	setTitle(home, 'Projects');
	toggleNavigation(draft, home, true);
	inheritHeader(draft, home);
	const sections = home.value.sections as PageNode[];
	for (const [i, { slug, title, cover }] of projectPages.entries()) {
		const study = addPage(draft, { kind: 'sections', path: `/${slug}`, title }, TID.now());
		inheritHeader(draft, study);
		// The same photo was used twice: replacing the cover must not release the study's image.
		study.value.sections = [structuredClone(sections[i])] as typeof study.value.sections;
		const photo = doc.tasks.find((task) => task.node === cover);
		if (photo?.kind !== 'uploadImage') throw new Error(`Missing cover: ${cover}`);
		draft.tasks.push({ ...photo, page: study.rkey });
		sections[i] = patchBlock(sections[i], { projectPage: pageUri(doc, study.rkey) });
	}
	doc.site.value = draft.site.value as typeof doc.site.value;
	doc.pages = draft.pages.map(({ rkey, value }) => ({
		rkey,
		key: rkey,
		cid: null,
		value: value as (typeof doc.pages)[number]['value']
	}));
	doc.tasks = draft.tasks;
}
