import {
	applyCalls,
	blobCid,
	childrenOf,
	taskKey,
	tasksOf,
	type CommandCall,
	type CorePageEditor,
	type PageDocument,
	type PageTask
} from '@atmo-dev/kit/page-editor/core';
import type { PageNode } from '@atmo-dev/kit/page';

type Drawing = Extract<PageTask, { kind: 'uploadDrawing' }>;

// Old drafts can queue several versions of the same drawing. Only the image's
// own CID identifies its current SVG, not order in the queue or in the log.
function drawingRepairs(doc: PageDocument): CommandCall[] {
	const groups = new Map<string, Drawing[]>();
	for (const task of doc.tasks) {
		if (task.kind !== 'uploadDrawing' || task.field !== 'content.image') continue;
		const key = JSON.stringify([task.page, task.node]);
		const group = groups.get(key);
		if (group) group.push(task);
		else groups.set(key, [task]);
	}
	const repairs: CommandCall[] = [];
	for (const group of groups.values()) {
		if (group.length < 2) continue;
		const first = group[0];
		const pages = doc.pages.filter((p) => taskKey(p) === first.page);
		if (pages.length !== 1) continue;
		const [page] = pages;
		const matches: PageNode[] = [];
		function visit(node: PageNode) {
			if (node.id === first.node) matches.push(node);
			childrenOf(node).forEach(visit);
		}
		if (Array.isArray(page.value.sections)) page.value.sections.forEach(visit);
		const [node] = matches;
		if (
			matches.length !== 1 ||
			childrenOf(node).length ||
			node.content?.$type !== 'page.atmo.content#image'
		)
			continue;
		const image = node.content.image;
		if (!image || typeof image !== 'object' || !('ref' in image)) continue;
		const current = group.find((task) => task.cid === image.ref?.$link);
		// A missing reference or conflicting bytes aren't evidence to discard an upload.
		const encoder = new TextEncoder();
		if (
			!current ||
			group.some(
				(task) => typeof task.svg !== 'string' || blobCid(encoder.encode(task.svg)) !== task.cid
			)
		)
			continue;
		const tasks = tasksOf(doc, page, new Set([node.id])).filter(
			(task) => task.kind !== 'uploadDrawing' || task.field !== first.field || task === current
		);
		repairs.push({ name: 'replaceNode', args: { page: page.rkey, node, tasks } });
	}
	return repairs;
}

/** Initial documents and guest imports are snapshots. Never change the source draft. */
export function recoverDrawings(doc: PageDocument): PageDocument {
	const result = applyCalls(doc, drawingRepairs(doc));
	return result.failed ? doc : result.doc;
}

/** Kit replays each eligible group of record logs as a single runAll. Include
 * repairs in that group so Undo and Redo never land on a stale upload queue. */
export function drawingReplay(core: CorePageEditor): CorePageEditor {
	return {
		...core,
		runAll(calls) {
			// Only old settings edits or a snapshot carrying multiple uploads can
			// introduce duplicates. Don't preflight ordinary draft restores again.
			const affected = calls.some(({ name, args }) =>
				name === 'editCard'
					? !!args.settings && typeof args.settings === 'object' && 'strokesJson' in args.settings
					: 'tasks' in args &&
						args.tasks &&
						args.tasks.length > 1 &&
						args.tasks.some((task) => task.kind === 'uploadDrawing')
			);
			if (!affected) return core.runAll(calls);
			const result = applyCalls(core.get().doc, calls, core.context);
			if (result.failed) return core.runAll(calls);
			return core.runAll([...calls, ...drawingRepairs(result.doc)]);
		}
	};
}
