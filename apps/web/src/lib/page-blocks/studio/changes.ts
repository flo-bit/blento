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

// A fresh snapshot for each command. A page clone includes the matching queued uploads;
// an erased piece relinquishes only its own slot (and shifts later slots by one).
export function change(ed: EditorState, section: PageNode) {
	const scene = readScene(blockOptions(section));
	let children = [...(section.children ?? [])];
	let tasks = tasksOf(ed.doc, ed.page, everyId([section]));
	function save(typing?: string) {
		const ids = everyId(children);
		return ed.replaceBlock(
			{ ...patchBlock(section, { ...scene }), children },
			tasks.filter((t) => ids.has(t.node) || t.node === section.id),
			typing
		);
	}
	function room(count = 1) {
		if (scene.pieces.length + count <= maxPieces) return true;
		ed.say(`This section holds up to ${maxPieces} pieces.`);
		return false;
	}
	function append(node: PageNode, extra: PageTask[] = []) {
		tasks.push(...extra);
		return children.push(node) - 1;
	}
	function clone(p: Piece, sheet: string) {
		const copy = { ...p, key: crypto.randomUUID(), sheet };
		if (p.slot >= 0) {
			const node = children[p.slot];
			if (!node) return;
			const id = `piece-${crypto.randomUUID()}`;
			copy.slot = append(
				{ ...node, id },
				tasks.flatMap((t) =>
					t.kind !== 'reuploadIcon' && t.node === node.id ? [{ ...t, node: id }] : []
				)
			);
		}
		scene.pieces.push(copy);
		return copy;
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
		duplicate(piece: Piece) {
			if (!room()) return;
			const copy = clone(piece, piece.sheet);
			if (!copy) return;
			copy.x += copy.x > 900 ? -40 : 40;
			copy.y += copy.y > 900 ? -40 : 40;
			copy.locked = false;
			if (save()) return copy.key;
		},
		drop(sheet: string, key?: string) {
			if (!key && scene.sheets.length === 1) return;
			const { pieces, slots } = remove(
				scene,
				scene.pieces.filter((p) => (key ? p.key === key : p.sheet === sheet))
			);
			children = children.filter((_, i) => !slots.includes(i));
			scene.pieces = pieces;
			if (!key) scene.sheets = scene.sheets.filter((id) => id !== sheet);
			return save();
		},
		insert(sheet: string, duplicate: boolean) {
			if (scene.sheets.length >= maxSheets) return;
			const id = crypto.randomUUID();
			scene.sheets.splice(scene.sheets.indexOf(sheet) + 1, 0, id);
			if (duplicate) {
				const original = scene.pieces.filter((p) => p.sheet === sheet);
				if (!room(original.length)) return;
				for (const p of original) if (!clone(p, id)) return;
			}
			if (save()) return id;
		}
	};
}
