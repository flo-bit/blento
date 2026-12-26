import type { PageNode } from '@atmo-dev/kit/page';
import type { PageDocument } from '@atmo-dev/kit/page-editor/core';
import { editSections } from './edit-draft.ts';
import { layouts } from './SwitcherLayouts.ts';
import { SITE, siteOf } from './preview-content.ts';
import starterImages from '#lib/og/starter-images.json';
import { samplePosts } from './preview-feed.ts';
import { entriesOf } from './preview-blog.ts';

// Only for the editor canvas, never for Preview, saves or the published renderer.
export const sampleRows = (node: PageNode) => samplePosts(node) ?? entriesOf(node);

// Compare authored content rather than marking records. This survives draft replay,
// disappears on replacement, and never puts an editor annotation into a publication.
let samples: Map<string, PageNode[]> | undefined;
function originals() {
	if (samples) return samples;
	const index = new Map<string, PageNode[]>();
	function add(node: PageNode) {
		const list = index.get(node.id) ?? [];
		list.push(node);
		index.set(node.id, list);
		for (const child of node.children ?? []) add(child as PageNode);
	}
	for (const { id } of layouts) editSections(id, SITE)?.forEach(add);
	return (samples = index);
}
export function examples(section: PageNode, doc: PageDocument) {
	const labels = new Set<string>();
	const page = doc.pages.find((page) => page.value.sections?.includes(section));
	let photo = 0;
	const photos: number[] = [];
	function check(node: PageNode) {
		for (const child of node.children ?? []) check(child as PageNode);
		if (
			node.presentation?.$type === 'page.atmo.presentation#image' ||
			(node.content?.$type === 'page.atmo.content#image' && node.id !== 'preview-drawing')
		)
			photo++;
		if (!node.id.startsWith('preview-') || node.generatedChildren) return;
		for (const original of originals().get(node.id) ?? []) {
			const content = original.content;
			if (!content) continue;
			if (content.$type === 'page.atmo.content#image') {
				const task = doc.tasks.find((task) => task.node === node.id && task.page === page?.rkey);
				// Browser compression can change the CID. Kit keeps the template ID and
				// supplied alt when it promotes a pending upload to a real image.
				const stored =
					node.content?.$type === 'page.atmo.content#image' &&
					((!!content.alt && node.content.alt === content.alt) ||
						('ref' in node.content.image &&
							Object.hasOwn(starterImages, node.content.image.ref.$link)));
				if (stored || (task?.kind === 'uploadImage' && task.alt === content.alt)) {
					photos.push(photo);
					break;
				}
				if (task?.kind === 'uploadDrawing' && node.id === 'preview-drawing')
					labels.add('Bicycle drawing');
				continue;
			}
			if (JSON.stringify(content) !== JSON.stringify(node.content)) continue;
			if (content.$type === 'page.atmo.content#text')
				labels.add(content.text.slice(0, 32).replace(/[*#]/g, '').trim());
			else if (content.$type === 'page.atmo.content#link') labels.add(content.title || 'Link');
			else
				labels.add(
					(
						{ 'preview-clock': 'Clock', 'preview-map': 'Map', 'preview-album': 'Album' } as Record<
							string,
							string
						>
					)[node.id] ?? 'Card'
				);
		}
	}
	check(section);
	if (
		section.id.startsWith('preview-') &&
		section === doc.pages[0].value.sections?.find((n) => n.id.startsWith('preview-'))
	) {
		for (const { id } of layouts) {
			const sample = siteOf(id);
			if (doc.site.value.name === sample.name) labels.add('Site name');
			if (doc.site.value.description === sample.description) labels.add('Site description');
		}
	}
	if (photos.length === 1) labels.add(photo === 1 ? 'Photo' : `Photo ${photos[0]}`);
	else if (photos.length > 1)
		labels.add(
			`Photos ${photos.at(-1)! - photos[0] === photos.length - 1 ? `${photos[0]}–${photos.at(-1)}` : photos.join(', ')}`
		);
	return [...labels].join(', ');
}
