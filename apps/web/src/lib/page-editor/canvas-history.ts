/**
 * A Canvas section's scene as a projection of the page editor's own history: Canvas commits become
 * one `replaceNode` of the section, so the toolbar's Undo, drafts and Publish see every edit, and
 * Canvas's undo is the page's.
 *
 * Card lifecycle follows the placements: a copied placement gets a deep copy of its card under a
 * new node id (so each card still has one placement), and a removed placement removes its card.
 */
import type { PageNode } from '@atmo-dev/kit/page';
import {
	cellsOf,
	everyId,
	itemOf,
	locate,
	setPositionOfNewItem,
	pageOf,
	tasksOf,
	type PageTask,
	type StoredPage
} from '@atmo-dev/kit/page-editor/core';
import type { EditHistory, HostObject, Scene } from '@atmo-dev/canvas/data';
import {
	isCanvas,
	readCanvas,
	refOf,
	withCanvas,
	writeCanvas,
	type CanvasOptions,
	type CanvasState
} from '../page/canvas.ts';
import type { EditorState } from './editor.svelte.ts';

type Data = Record<string, unknown>;

/** New ids for a copied card and everything inside it, unique on the page. */
function copyNode(node: PageNode, taken: Set<string>): PageNode {
	const fresh = (id: string) => {
		const base = id.replace(/-copy(-\d+)?$/, '');
		let next = `${base}-copy`;
		for (let n = 2; taken.has(next); n++) next = `${base}-copy-${n}`;
		taken.add(next);
		return next;
	};
	const copy = structuredClone(node);
	const walk = (item: PageNode) => {
		item.id = fresh(item.id);
		for (const child of item.children ?? []) walk(child);
	};
	walk(copy);
	return copy;
}

/** A copied card's grid cells, for readers without Canvas: free ones, not over the original. */
function withFreeCell(copy: PageNode, grid: PageNode): PageNode {
	if (!copy.placement) return copy;
	const item = { ...itemOf(copy), x: 0, y: 0, mobileX: 0, mobileY: 0 };
	setPositionOfNewItem(item, cellsOf(grid));
	return {
		...copy,
		placement: {
			$type: 'page.atmo.placement#gridCell',
			default: { x: item.mobileX, y: item.mobileY, width: item.mobileW, height: item.mobileH },
			wide: { x: item.x, y: item.y, width: item.w, height: item.h }
		} as PageNode['placement']
	};
}

/** Tasks of a copied subtree, moved to the copy's ids (same order of a depth-first walk). */
function copyTasks(tasks: PageTask[], from: PageNode, to: PageNode): PageTask[] {
	const ids = new Map<string, string>();
	const pair = (a: PageNode, b: PageNode) => {
		ids.set(a.id, b.id);
		(a.children ?? []).forEach((child, i) => pair(child, b.children![i]));
	};
	pair(from, to);
	return tasks.flatMap((task) => {
		const id = ids.get(task.node);
		return id ? [{ ...task, node: id } as PageTask] : [];
	});
}

/**
 * The section's next node for a committed scene: placements kept as given, cards added for copied
 * placements and removed with their placements. Null when nothing changed.
 */
export function commitScene(
	ed: Pick<EditorState, 'doc'> & { page: StoredPage },
	section: PageNode,
	scene: Scene,
	options: CanvasOptions,
	kept: Data[]
): { node: PageNode; tasks: PageTask[] } {
	const children = [...(section.children ?? [])];
	const byRef = new Map(children.map((child) => [refOf(child.id), child]));
	const taken = everyId(
		(Array.isArray(ed.page.value.sections) ? ed.page.value.sections : []) as PageNode[]
	);
	let tasks = tasksOf(ed.doc, ed.page, everyId([section]));
	const used = new Set<string>();
	const objects = scene.objects.map((object) => {
		if (object.kind !== 'host') return object;
		if (!used.has(object.ref)) {
			used.add(object.ref);
			return object;
		}
		// A second placement of one card: a copy of the card, placed where the copy was put.
		const original = byRef.get(object.ref);
		if (!original) return object;
		const copy = withFreeCell(copyNode(original, taken), { ...section, children });
		const at = children.indexOf(original);
		children.splice(at + 1, 0, copy);
		const ref = refOf(copy.id);
		byRef.set(ref, copy);
		tasks = [...tasks, ...copyTasks(tasks, original, copy)];
		used.add(ref);
		return { ...object, ref } satisfies HostObject;
	});
	const remaining = children.filter((child) => used.has(refOf(child.id)));
	const ids = everyId(remaining);
	tasks = tasks.filter((task) => task.node === section.id || ids.has(task.node));
	const next = withCanvas(
		{ ...section, children: remaining },
		writeCanvas((section.style as Data | undefined)?.canvas, { ...scene, objects }, options, kept)
	);
	return { node: next, tasks };
}

/**
 * `EditHistory<Scene>` over the page editor. `current` is always read from the document, so undo
 * from the toolbar, a draft reload or a card edit elsewhere shows at once.
 *
 * Bound to one page: two pages can each have a section called `canvas`, and a commit made after the
 * editor switched pages must never write this page's scene into the other one.
 */
export class SectionHistory implements EditHistory<Scene> {
	#state: CanvasState;
	#node: PageNode | undefined;
	#listeners = new Set<() => void>();
	#off: () => void;
	readonly page: string;

	constructor(
		private ed: EditorState,
		private id: string,
		page = ed.open
	) {
		this.page = page;
		this.#state = this.#read()!;
		this.#off = ed.core.subscribe(() => {
			const node = this.section;
			if (!node || node === this.#node) return;
			this.#read();
			for (const listener of this.#listeners) listener();
		});
	}
	get section(): PageNode | undefined {
		const at = locate(this.ed.doc, this.page, this.id);
		// Only a section of this page, never a card or another page's section.
		return at && !at.parent && isCanvas(at.node) ? at.node : undefined;
	}
	#read() {
		const node = this.section;
		if (!node) return this.#state;
		if (node !== this.#node) {
			this.#node = node;
			this.#state = readCanvas(node, undefined, this.page);
		}
		return this.#state;
	}
	get state() {
		return this.#read();
	}
	get current() {
		return this.#read().scene;
	}
	get canUndo() {
		return this.ed.snap.canUndo;
	}
	get canRedo() {
		return this.ed.snap.canRedo;
	}
	commit(next: Scene, _label?: string, options = this.state.options) {
		const node = this.section;
		const page = pageOf(this.ed.doc, this.page);
		// A scene made for another section (a stale editor after a page switch) is not written.
		if (!node || !page || next.id !== this.#state.scene.id || node !== this.#node) return;
		// Only an edit of what is shown now may take anything away. Canvas builds every edit from
		// `current` (`{ ...scene, objects }`), which keeps its `assets` object; each new read of the
		// document makes a new one. A scene from an earlier read would silently drop whatever was
		// added since (a card, its pending upload), so it is refused. Adding is always fine.
		const current = this.#state.scene;
		const kept = new Set(next.objects.map((o) => o.id));
		const removes = current.objects.some((o) => !kept.has(o.id));
		if (removes && next.assets !== current.assets)
			throw new Error('This canvas changed meanwhile. Try again.');
		const made = commitScene({ doc: this.ed.doc, page }, node, next, options, this.state.kept);
		const result = this.ed.core.run('replaceNode', {
			page: this.page,
			node: made.node,
			tasks: made.tasks
		});
		if ('error' in result) this.ed.say(result.error.message);
	}
	/** Surface or opening view: one undo step, the scene as it is. */
	setOptions(options: CanvasOptions) {
		this.commit(this.current, 'Canvas options', options);
	}
	undo() {
		this.ed.undo();
	}
	redo() {
		this.ed.redo();
	}
	subscribe(listener: () => void) {
		this.#listeners.add(listener);
		return () => this.#listeners.delete(listener);
	}
	destroy() {
		this.#off();
		this.#listeners.clear();
	}
}
