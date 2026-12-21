import type { PageNode } from '@atmo-dev/kit/page';
import type { PageTask } from '@atmo-dev/kit/page-editor/core';
import { coverField, pageEvent } from '../page/cards/event/snapshot.ts';

/** Like style.feed and the map snapshot, this is a versioned enhancement of
 * content older apps can already display. No external record or generated source. */
export function writePageEvent(
	node: PageNode,
	tasks: PageTask[],
	page: string,
	settings: Record<string, unknown>,
	urls: string[]
) {
	const event = pageEvent(settings.event);
	if (!event) return { error: 'Check the event details.' } as const;
	const { source, tickets, name, startsAt, timezone, location } = event;
	const uri = (source || tickets) as `https://${string}` | undefined;
	const description = [
		new Intl.DateTimeFormat('en-US', {
			dateStyle: 'medium',
			timeStyle: 'short',
			timeZone: timezone
		}).format(new Date(startsAt)),
		timezone,
		location
	]
		.filter(Boolean)
		.join(' · ');
	const content: PageNode['content'] = uri
		? { $type: 'page.atmo.content#link', uri, title: name, description }
		: { $type: 'page.atmo.content#text', format: 'plain', text: `${name}\n${description}` };
	const old = (node.style as { pageEvent?: Record<string, unknown> })?.pageEvent;
	const saved: Record<string, unknown> = { ...old, version: 1 };
	for (const key of ['source', 'tickets', 'endsAt', 'location']) delete saved[key];
	Object.assign(saved, event);
	if (settings.coverChange !== undefined) {
		delete saved.cover;
		tasks = tasks.filter(
			(task) => task.node !== node.id || !('field' in task) || task.field !== coverField
		);
		if (settings.coverChange instanceof Blob) {
			const url = URL.createObjectURL(settings.coverChange);
			urls.push(url);
			tasks.push({ kind: 'uploadImage', page, node: node.id, field: coverField, url });
		}
	}
	const style = { ...node.style, pageEvent: saved };
	const fallback = { ...node.fallback, title: name, description };
	if (uri) fallback.uri = uri;
	else delete fallback.uri;
	const next: PageNode = {
		...node,
		style,
		content: node.content?.$type === content.$type ? { ...node.content, ...content } : content,
		fallback
	};
	return { node: next, tasks };
}
