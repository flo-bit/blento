import type { PageNode } from '@atmo-dev/kit/page';
import type { Pin } from '../stickers/records.ts';
import { everyId, tasksOf, pasteFile, type PageTask } from '@atmo-dev/kit/page-editor/core';
import { blockOptions, patchBlock } from '#lib/page/blocks.ts';
import type { EditorState } from '#lib/page-editor/editor.svelte.ts';
import {
	clamp,
	create,
	maxPieces,
	maxSheets,
	paper,
	readScene,
	remove,
	type Kind,
	type Piece
} from './scene.ts';

// Read only validated fields for display, but keep extension fields and unrecognized
// rows on writes. Unknown media still reference child slots after a deletion.
export function storedPieces(section: PageNode, pieces: Piece[], removed: number[] = []) {
	const options = blockOptions(section);
	if (!Array.isArray(options.pieces)) return pieces;
	const known = new Set(readScene(options).pieces.map((p) => p.key));
	const originals = new Map<string, Record<string, unknown>>();
	const extra = [];
	for (const row of options.pieces) {
		if (known.has(row?.key) && !originals.has(row.key)) originals.set(row.key, row);
		else if (Number.isInteger(row?.slot) && removed.length)
			extra.push({ ...row, slot: row.slot - removed.filter((i) => i < row.slot).length });
		else extra.push(row);
	}
	return [...pieces.map((p) => ({ ...originals.get(p.key), ...p })), ...extra];
}

// A fresh snapshot for each command. An erased piece relinquishes only its own slot.
export function change(ed: EditorState, section: PageNode) {
	const scene = readScene(blockOptions(section), section.preset === 'zine');
	let children = [...(section.children ?? [])];
	let tasks = tasksOf(ed.doc, ed.page, everyId([section]));
	function save(typing?: string, removed?: number[]) {
		const ids = everyId(children);
		return ed.replaceBlock(
			{
				...patchBlock(section, {
					sheets: scene.sheets,
					pieces: storedPieces(section, scene.pieces, removed)
				}),
				children
			},
			tasks.filter((t) => ids.has(t.node) || t.node === section.id),
			typing
		);
	}
	function room() {
		if (scene.pieces.length < maxPieces) return true;
		ed.say(`This section holds up to ${maxPieces} pieces.`);
		return false;
	}
	function append(node: PageNode, extra: PageTask[] = []) {
		tasks.push(...extra);
		return children.push(node) - 1;
	}
	return {
		add(sheet: string, kind: Kind, file?: File, point?: { x: number; y: number }, sticker?: Pin) {
			if (!room() || !scene.sheets.includes(sheet)) return;
			const piece = create(kind, sheet);
			const id = `piece-${piece.key}`;
			// Offset another copy of the same kind rather than concealing it exactly.
			const peers = scene.pieces.filter((p) => p.sheet === sheet && p.kind === kind);
			for (const offset of [0, 60, -60, 120, -120, 180, -180]) {
				piece.x = piece.y = 500 + offset;
				if (!peers.some((p) => Math.hypot(p.x - piece.x, p.y - piece.y) < 40)) break;
			}
			if (kind === 'type') {
				const { background } = paper(blockOptions(section), section.preset === 'zine');
				const rgb = Number.parseInt(background.slice(1), 16);
				if (
					background !== 'transparent' &&
					0.299 * (rgb >> 16) + 0.587 * ((rgb >> 8) & 255) + 0.114 * (rgb & 255) < 128
				)
					piece.color = '#ffffff';
			}
			if (point && Number.isFinite(point.x) && Number.isFinite(point.y)) {
				piece.x = clamp(point.x, 0, 1000);
				piece.y = clamp(point.y, 0, 1000);
			}
			if (kind === 'type')
				piece.slot = append({
					id,
					kind: 'leaf',
					content: { $type: 'page.atmo.content#text', text: '' }
				});
			let url: string | undefined;
			if (kind === 'photo' && sticker) {
				piece.sticker = sticker;
				piece.width = 245;
				piece.slot = append({
					id,
					kind: 'leaf',
					content: {
						$type: 'page.atmo.content#link',
						uri: sticker.uri as `at://${string}`,
						title: sticker.alt || sticker.name
					}
				});
			} else if (kind === 'photo') {
				if (!file || !/^image\/(png|jpeg|webp|gif|avif)$/i.test(file.type)) {
					ed.say('Choose a PNG, JPEG, WebP, GIF or AVIF.');
					return;
				}
				if (!file.size || file.size > 10_000_000) {
					ed.say('Choose an image up to 10 MB.');
					return;
				}
				url = URL.createObjectURL(file);
				const result = pasteFile(ed.doc, file, url, { page: ed.open, id });
				if (result?.name !== 'insertNode') {
					URL.revokeObjectURL(url);
					return;
				}
				piece.slot = append(result.args.node, result.args.tasks);
			}
			scene.pieces.push(piece);
			if (save()) return piece.key;
			if (url) URL.revokeObjectURL(url);
		},
		text(p: Piece, text: string) {
			const node = children[p.slot];
			if (node?.content?.$type !== 'page.atmo.content#text') return;
			children[p.slot] = { ...node, content: { ...node.content, text } };
			save(`text:${p.key}`);
		},
		alt(p: Piece, alt: string) {
			const node = children[p.slot];
			if (!node) return;
			tasks = tasks.map((t) =>
				t.node === node.id && t.kind === 'uploadImage' ? { ...t, alt } : t
			);
			const content = node.content;
			if (content && 'image' in content && content.image && typeof content.image === 'object') {
				children[p.slot] = {
					...node,
					content: { ...content, image: { ...content.image, alt } }
				} as PageNode;
			}
			save(`alt:${p.key}`);
		},
		drop(sheet: string, key?: string, partner?: string) {
			const doomed = new Set([sheet, partner]);
			if (!key && scene.sheets.every((id) => doomed.has(id))) return;
			const { pieces, slots } = remove(
				scene,
				scene.pieces.filter((p) => (key ? p.key === key : doomed.has(p.sheet)))
			);
			children = children.filter((_, i) => !slots.includes(i));
			scene.pieces = pieces;
			if (!key) scene.sheets = scene.sheets.filter((id) => !doomed.has(id));
			return save(undefined, slots);
		},
		addSpread(after: string) {
			if (scene.sheets.length + 2 > maxSheets) return;
			const id = crypto.randomUUID();
			// Always keep the existing back cover last, even when selected.
			const last = scene.sheets.length - 1;
			// Insert before any unpaired legacy leaf so the new pages face each other.
			const at = Math.max(1, Math.min(scene.sheets.indexOf(after) + 1, last % 2 ? last : last - 1));
			scene.sheets.splice(at, 0, id, crypto.randomUUID());
			if (save()) return id;
		}
	};
}
