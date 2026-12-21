import { tick } from 'svelte';
import type { PageNode } from '@atmo-dev/kit/page';
import { pageOf } from '@atmo-dev/kit/page-editor/core';
import { cellOf, kindOf, sectionsOf } from '../document.ts';
import type { EditorState } from '../editor.svelte.ts';

const timing = { duration: 170, easing: 'cubic-bezier(.2, .75, .25, 1)' };
const frames = '.section-frame.editing';
const cards =
	'.solo-edit [data-sticker-card], [data-transfer-grid] > [data-node], [data-list-rows] > [data-row]';

// Ignore typing, theme changes and selection. Animate a section reorder on the
// keyed frames, not their children, including when history replays the move.
function subjects(ed: EditorState, before: PageNode[], after: PageNode[]) {
	const previous = new Map(before.map((section) => [section.id, section]));
	let reordered = false;
	for (const [index, section] of after.entries()) {
		const old = previous.get(section.id);
		if (old && before[index] !== old) reordered = true;
		previous.delete(section.id);
		if (old === section || old?.children === section.children) continue;
		const kind = kindOf(section);
		if (kind !== 'grid' && kind !== 'links' && kind !== 'card') continue;
		const from = old?.children ?? [];
		const to = section.children ?? [];
		if (from.length !== to.length) return cards;
		for (const [i, node] of to.entries()) {
			if (from[i].id !== node.id) return cards;
			if (kind !== 'grid' || node.placement === from[i].placement) continue;
			const arrangement = ed.gridArrangement(section);
			const a = cellOf(from[i], arrangement);
			const b = cellOf(node, arrangement);
			if (a.x !== b.x || a.y !== b.y) return cards;
		}
	}
	if ([...previous.values()].some((section) => kindOf(section) === 'card')) return cards;
	if (reordered && !previous.size && before.length === after.length) return frames;
}

// Use editor-local coordinates so scrolling never looks like a card move.
function positions(root: HTMLElement, selector: string) {
	const origin = root.getBoundingClientRect();
	const boxes = new Map<
		HTMLElement,
		{ x: number; y: number; width: number; height: number; visible: boolean }
	>();
	for (const node of root.querySelectorAll<HTMLElement>(selector)) {
		const { left, top, bottom, width, height } = node.getBoundingClientRect();
		boxes.set(node, {
			x: left - origin.left,
			y: top - origin.top,
			width,
			height,
			visible: bottom >= 0 && top <= innerHeight && width > 0
		});
	}
	return boxes;
}

/** Subscribe before keyed children reconcile. A transaction can emit several snapshots in a tick. */
export function layoutMotion(ed: EditorState, root: HTMLElement) {
	const playing = new Set<Animation>();
	function play(node: HTMLElement, id: string, frames: Keyframe[]) {
		const animation = node.animate(frames, { id, ...timing });
		playing.add(animation);
		animation.onfinish = animation.oncancel = () => {
			playing.delete(animation);
			if (id === 'card-remove') node.remove();
		};
	}
	function stop() {
		for (const animation of playing) animation.cancel();
		playing.clear();
	}

	let doc = ed.doc;
	let pending = false;
	let active = true;
	const unsubscribe = ed.core.subscribe((snapshot) => {
		if (snapshot.doc === doc) return;
		const previous = doc;
		doc = snapshot.doc;
		if (document.hidden || pending) return;
		const selector = subjects(ed, sectionsOf(pageOf(previous, ed.open)), ed.sections);
		if (!selector) return;

		// A reversal starts at the currently painted position, not the last target.
		const before = positions(root, selector);
		stop();
		pending = true;
		void tick().then(() => {
			pending = false;
			if (!active || !root.isConnected || document.hidden) return;
			const after = positions(root, selector);
			const height = root.clientHeight;
			for (const [card, box] of after) {
				const from = before.get(card);
				if (!box.visible && !from?.visible) continue;
				if (!from) {
					play(card, 'card-add', [
						{ opacity: 0.35, transform: 'scale(.975)' },
						{ opacity: 1, transform: 'none' }
					]);
				} else if (from.x !== box.x || from.y !== box.y) {
					play(card, selector === frames ? 'section-move' : 'card-move', [
						{ translate: `${from.x - box.x}px ${from.y - box.y}px` },
						{ translate: 'none' }
					]);
				}
			}
			// Never keep a deleted editor (or a copy with live controls/media) in the DOM.
			for (const [card, box] of before) {
				if (card.isConnected || !box.visible || box.y >= height) continue;
				const trace = document.createElement('span');
				trace.ariaHidden = 'true';
				trace.className =
					'pointer-events-none absolute rounded-card bg-current/10 ring-1 ring-current/20';
				// Removing a tall last card must not restore the page's old scroll height.
				trace.style.cssText = `opacity:0;left:${box.x}px;top:${box.y}px;width:${box.width}px;height:${Math.min(box.height, height - box.y)}px`;
				root.append(trace);
				play(trace, 'card-remove', [
					{ opacity: 1, scale: 1 },
					{ opacity: 0, scale: 0.94 }
				]);
			}
		});
	});
	document.addEventListener('visibilitychange', stop);
	return () => {
		active = false;
		unsubscribe();
		document.removeEventListener('visibilitychange', stop);
		stop();
	};
}
