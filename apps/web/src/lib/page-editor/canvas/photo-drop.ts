/**
 * Image files dropped from the desktop onto a photo. With both `replace` and
 * `add`, the upper half replaces the photo and the lower half adds the files
 * after it; several files always add. The label follows the pointer.
 */
export type PhotoDrop = {
	replace?: (file: File) => void;
	add?: (files: File[]) => void;
	disabled?: boolean;
	/** Listen on the parent, for a control rendered inside the photo's frame. */
	parent?: boolean;
};

const files = (event: DragEvent) => !!event.dataTransfer?.types.includes('Files');

export function photoDrop(node: HTMLElement, options: PhotoDrop) {
	let current = options;
	let depth = 0;
	const element = options.parent ? node.parentElement! : node;
	const overlay = document.createElement('div');
	overlay.className = 'photo-drop';
	overlay.setAttribute('aria-hidden', 'true');
	overlay.style.cssText =
		'position:absolute;left:0;right:0;z-index:60;display:grid;place-items:center;pointer-events:none;' +
		'border-radius:inherit;background:color-mix(in srgb,var(--color-accent-500,#f43f5e) 32%,#0006);' +
		'outline:2px dashed white;outline-offset:-6px;color:white;font:600 14px/1.2 system-ui,sans-serif;';
	const label = document.createElement('span');
	label.style.cssText = 'padding:6px 12px;border-radius:999px;background:#000b';
	overlay.append(label);

	function mode(event: DragEvent): 'replace' | 'add' | undefined {
		const many = (event.dataTransfer?.items.length ?? 1) > 1;
		if (!current.replace || many) return current.add ? 'add' : undefined;
		if (!current.add) return 'replace';
		const box = element.getBoundingClientRect();
		// A drop on the centered Edit image affordance replaces, even at a
		// fractional pixel boundary. Keep the lower add target distinct.
		return event.clientY <= box.top + box.height / 2 + 1 ? 'replace' : 'add';
	}
	function show(which: 'replace' | 'add') {
		const both = !!(current.replace && current.add);
		overlay.dataset.mode = both ? which : 'whole';
		overlay.style.top = both && which === 'add' ? '50%' : '0';
		overlay.style.bottom = both && which === 'replace' ? '50%' : '0';
		label.textContent = which === 'replace' ? 'Replace photo' : 'Add photos';
		if (!overlay.isConnected) element.append(overlay);
	}
	function hide() {
		depth = 0;
		overlay.remove();
	}
	function enter(event: DragEvent) {
		if (current.disabled || !files(event)) return;
		depth++;
	}
	function over(event: DragEvent) {
		if (current.disabled || !files(event)) return;
		const which = mode(event);
		if (!which) return;
		event.preventDefault();
		event.stopPropagation();
		if (event.dataTransfer) event.dataTransfer.dropEffect = 'copy';
		show(which);
	}
	function leave(event: DragEvent) {
		if (!files(event)) return;
		depth = Math.max(0, depth - 1);
		if (!depth || !(event.relatedTarget instanceof Node) || !element.contains(event.relatedTarget))
			hide();
	}
	function drop(event: DragEvent) {
		if (current.disabled || !files(event)) return;
		const which = mode(event);
		hide();
		const list = Array.from(event.dataTransfer?.files ?? []);
		if (!which || !list.length) return;
		event.preventDefault();
		event.stopPropagation();
		if (which === 'replace' && list.length === 1) current.replace?.(list[0]);
		else current.add?.(list);
	}
	// Escape or a drop elsewhere ends the drag without a leave event on us.
	const end = () => hide();
	element.addEventListener('dragenter', enter);
	element.addEventListener('dragover', over);
	element.addEventListener('dragleave', leave);
	element.addEventListener('drop', drop);
	window.addEventListener('dragend', end);
	window.addEventListener('drop', end);
	return {
		update(next: PhotoDrop) {
			current = next;
			if (next.disabled) hide();
		},
		destroy() {
			hide();
			element.removeEventListener('dragenter', enter);
			element.removeEventListener('dragover', over);
			element.removeEventListener('dragleave', leave);
			element.removeEventListener('drop', drop);
			window.removeEventListener('dragend', end);
			window.removeEventListener('drop', end);
		}
	};
}
