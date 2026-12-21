import { likelyArticleInput, singleArticleInput } from './article-input.ts';
import { youtubeChannel } from '../page/youtube-channel.ts';
import { maxPastedLinks, needsDisclosure, pastedLinks } from './paste-links.ts';
import { validImage } from '../page-blocks/media/upload.ts';
import type { EditorState } from './editor.svelte.ts';
import { cardOf, duplicateCard, revealCard, transfer, type Card } from './compose.ts';

// Keep publication homepages and author profiles on their normal social paste path.
function articlePath(href: string) {
	const { hostname, pathname } = new URL(href);
	if (/(^|\.)substack\.com$/.test(hostname)) return /^\/(?:[^/]+\/)?p\/[^/]+/.test(pathname);
	if (/(^|\.)medium\.com$/.test(hostname))
		return /^\/[^/]+\/[^/]+/.test(pathname) || /-[\da-f]{12}\/?$/i.test(pathname);
	return false;
}

// A fresh opaque marker only. Neither authored data, task URLs, nor Kit records leave this tab.
// A different system clipboard (even another editor's marker) never reuses a stale card.
const marker = 'application/x-atmo-page-card';
export function canvasClipboard(
	ed: EditorState,
	blocked: () => boolean,
	choose?: (href: string) => void,
	channel?: (url: string) => boolean
) {
	let copied: { key: string; card: Card } | undefined;
	let composing = false;
	function available(event: Event) {
		if (
			event.defaultPrevented ||
			composing ||
			blocked() ||
			ed.blank ||
			ed.preview ||
			ed.settingsOpen ||
			ed.publish !== 'idle'
		)
			return false;
		if (
			document.getSelection()?.isCollapsed === false ||
			document.querySelector(
				'[role=dialog]:not([data-state=closed]),dialog[open],[aria-modal=true]'
			)
		)
			return false;
		return !event
			.composedPath()
			.some(
				(el) =>
					el instanceof HTMLElement &&
					(el.isContentEditable ||
						el.matches(
							'input,textarea,select,[role=textbox],[role=menu],[role=listbox],[role=slider],aside'
						))
			);
	}
	// Tab can move to another card without changing the pointer selection. Native
	// copy events can target the document body, so use focus for both shortcuts.
	function shortcutCard() {
		const focused = document.activeElement?.closest<HTMLElement>('[data-node]');
		return cardOf(ed, focused?.dataset.node ?? ed.selected);
	}
	function copy(event: ClipboardEvent) {
		if (!event.clipboardData || !available(event)) return;
		const card = shortcutCard();
		if (!card) return;
		const key = crypto.randomUUID();
		event.clipboardData.setData(marker, key);
		event.preventDefault();
		copied = { key, card };
		ed.say('Card copied. Paste on any page here.');
	}
	function paste(event: ClipboardEvent) {
		const data = event.clipboardData;
		if (!data || !available(event)) return;
		const key = data.getData(marker);
		if (key) {
			if (key !== copied?.key) return;
			event.preventDefault();
			transfer(ed, copied.card, { page: ed.open, section: ed.section?.id }, 'copy');
			return;
		}
		const file = data.files[0];
		const links = file ? null : pastedLinks(data.getData('text/plain'));
		if (file) {
			if (!file.type.startsWith('image/')) return;
			if (data.files.length !== 1 || !validImage(file) || file.type === 'image/svg+xml')
				return ed.say('Paste one PNG, JPEG, GIF or WebP up to 10 MB.');
		} else {
			if (!links) return;
			if (links.some(needsDisclosure)) {
				event.preventDefault();
				if (choose && links.length === 1) return choose(links[0]);
				return ed.say('A link may contain a private key. Add it separately.');
			}
			// A document reference or likely writing that would otherwise be a plain link.
			// No lookup or placement change before the user chooses the article option.
			if (choose && links.length === 1) {
				const href = links[0];
				const input = singleArticleInput(href);
				const type = input && likelyArticleInput(href) && ed.detect(href)?.element.type.cardType;
				if (input?.document || type === 'link' || (type === 'bigsocial' && articlePath(href))) {
					event.preventDefault();
					return choose(href);
				}
			}
			if (links.some((link) => link.startsWith('at://') && !ed.detect(link))) return;
		}
		event.preventDefault();
		if (links?.length === 1 && youtubeChannel(links[0]) && channel?.(links[0])) return;
		ed.beginAdd();
		try {
			if (file) {
				const before = ed.selected;
				ed.addImageFile(file);
				if (ed.selected && ed.selected !== before) revealCard(ed, ed.selected);
			} else if (links) {
				if (links.length > maxPastedLinks)
					return ed.say(`Paste up to ${maxPastedLinks} links at once.`);
				const result = ed.addFromUrls(links);
				if (!result) ed.say('Choose a section that accepts links.');
				else if ('error' in result) ed.say(result.error);
				else {
					revealCard(ed, result.id);
					if (links.length > 1) ed.say(`Added ${links.length} cards.`);
				}
			}
		} finally {
			ed.endAdd();
		}
	}
	function duplicate(event: KeyboardEvent) {
		if (event.isComposing || event.altKey || event.shiftKey || !available(event)) return;
		const card = shortcutCard();
		if (!card) return;
		event.preventDefault();
		if (!event.repeat) duplicateCard(ed, card);
	}
	return { copy, paste, duplicate, setComposing: (on: boolean) => (composing = on) };
}
