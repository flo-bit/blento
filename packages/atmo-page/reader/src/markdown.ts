/** A small Markdown subset rendered to DOM nodes: no HTML passes through. */
import { h, safeHref } from './dom.ts';

function inline(text: string): (Node | string)[] {
	const out: (Node | string)[] = [];
	const pattern = /\*\*(.+?)\*\*|\*(.+?)\*|`([^`]+)`|\[([^\]]+)\]\(([^)\s]+)\)/g;
	let last = 0;
	for (const match of text.matchAll(pattern)) {
		out.push(text.slice(last, match.index));
		if (match[1]) out.push(h('strong', {}, ...inline(match[1])));
		else if (match[2]) out.push(h('em', {}, ...inline(match[2])));
		else if (match[3]) out.push(h('code', {}, match[3]));
		else out.push(h('a', { href: safeHref(match[5]) }, ...inline(match[4])));
		last = match.index! + match[0].length;
	}
	out.push(text.slice(last));
	return out;
}

export function markdown(source: string): HTMLElement {
	const root = h('div', { class: 'prose' });
	const lines = source.replace(/\r/g, '').split('\n');
	for (let i = 0; i < lines.length; i++) {
		const line = lines[i];
		if (!line.trim()) continue;
		const heading = /^(#{1,4})\s+(.*)$/.exec(line);
		if (heading) {
			root.append(h(`h${heading[1].length}`, {}, ...inline(heading[2])));
		} else if (line.startsWith('```')) {
			const code: string[] = [];
			while (++i < lines.length && !lines[i].startsWith('```')) code.push(lines[i]);
			root.append(h('pre', {}, code.join('\n')));
		} else if (/^\s*[-*]\s+/.test(line)) {
			const list = h('ul', {});
			for (; i < lines.length && /^\s*[-*]\s+/.test(lines[i]); i++) {
				list.append(h('li', {}, ...inline(lines[i].replace(/^\s*[-*]\s+/, ''))));
			}
			i--;
			root.append(list);
		} else if (line.startsWith('>')) {
			root.append(h('blockquote', {}, ...inline(line.replace(/^>\s?/, ''))));
		} else {
			const paragraph = [line];
			while (
				i + 1 < lines.length &&
				lines[i + 1].trim() &&
				!/^(#{1,4}\s|```|\s*[-*]\s|>)/.test(lines[i + 1])
			) {
				paragraph.push(lines[++i]);
			}
			root.append(h('p', {}, ...inline(paragraph.join(' '))));
		}
	}
	return root;
}
