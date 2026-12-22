import { isImageBlob, type PageNode } from '@atmo-dev/kit/page';
import { everyId, tasksOf } from '@atmo-dev/kit/page-editor/core';
import { articleStyle } from '../page/article.ts';
import { centered, withFrame } from '../page/image-frame.ts';
import type { EditorState } from './editor.svelte.ts';
import { isPageLink } from './destination.ts';

// A picker in Settings and a drop on the canvas can target the same field.
// Track the intent on the editor, not on either (short-lived) control.
export type ImageChange = {
	current: () => PageNode | undefined;
	cancel: () => void;
	commitLink: (url: string) => void;
};

export function imageChanges(ed: EditorState) {
	const pending = new Map<string, (standIn?: string) => PageNode | undefined>();
	function begin(node: PageNode, field: 'image' | 'favicon' = 'image'): ImageChange {
		const page = ed.open;
		const history = ed.historyRevision;
		const id = node.id;
		const key = `${field}:${id}`;
		const type = ed.typeOf(node)?.type;
		const data = ed.settingsOf(node);
		const previous = source(data[field]);
		function current(standIn?: string) {
			if (ed.preview || ed.open !== page || ed.historyRevision !== history) return;
			const target = ed.find(id)?.node;
			if (!target || ed.typeOf(target)?.type !== type) return;
			const settings = ed.settingsOf(target);
			if (source(settings[field]) !== previous) return;
			// An internal link temporarily uses a web URL inside editCard's transaction.
			if (
				settings.href === data.href ||
				(standIn && settings.href === standIn && isPageLink(ed.did, data.href))
			)
				return target;
		}
		pending.set(key, current);
		const live = () => (pending.get(key) === current ? current() : undefined);
		function cancel() {
			if (pending.get(key) === current) pending.delete(key);
		}
		return {
			current: live,
			cancel,
			commitLink(url) {
				const link = live();
				cancel();
				if (link && articleStyle(link) && field === 'image') {
					const error = ed.editCard(link, { ...ed.settingsOf(link), image: url });
					if (error) ed.say(error);
					return;
				}
				if (
					!link ||
					type !== 'link' ||
					ed.typeOf(link)?.level !== 'content' ||
					link.content?.$type !== 'page.atmo.content#link'
				)
					return;
				// The generic settings diff cannot see a previous pending upload. Swap
				// exactly this field and its task in a single, ungrouped undo step.
				const part = field === 'favicon' ? 'icon' : 'image';
				const path = `content.${part}`;
				const content = { ...link.content };
				const tasks = tasksOf(ed.doc, ed.page, everyId([link]));
				const matching = tasks.filter(
					(task) => task.node === id && 'field' in task && task.field === path
				);
				const old = matching[0];
				const alt = content[part]?.alt ?? (old && 'alt' in old ? old.alt : undefined);
				delete content[part];
				const next = { ...link, content };
				const result = ed.core.run('replaceNode', {
					page,
					node: part === 'image' ? withFrame(next, { ...centered, ratio: 'original' }) : next,
					tasks: [
						...tasks.filter((task) => !matching.includes(task)),
						{
							kind: 'uploadImage',
							page: ed.page.key ?? page,
							node: id,
							field: path,
							url,
							...(alt !== undefined && { alt })
						}
					]
				});
				if ('error' in result) ed.say(result.error.message);
			}
		};
	}
	return {
		begin,
		get pending() {
			return pending.size > 0;
		},
		// Check each document change, including removal and a URL changed back
		// before compression finishes. A title edit does not retire an upload.
		prune(standIn: string) {
			for (const [key, current] of pending) if (!current(standIn)) pending.delete(key);
		},
		clear: () => pending.clear()
	};
}

// Kit can copy a stored blob when editing another field of the same card.
function source(value: unknown) {
	return isImageBlob(value) ? value.ref.$link : value;
}
