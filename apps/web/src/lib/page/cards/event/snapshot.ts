import type { BlobRef, PageNode } from '@atmo-dev/kit/page';
import { blobRef } from '../../share-content.ts';
import { zone } from './invite.ts';
import { isHandle } from '@atcute/lexicons/syntax';

export const coverField = 'style.pageEvent.cover';
export type PageEvent = {
	name: string;
	startsAt: string;
	timezone: string;
	endsAt?: string;
	location?: string;
	source?: string;
	tickets?: string;
};

/** Never persist invite parameters, signed URLs or calendar subscription secrets. */
export function publicLink(raw: string) {
	const value = raw.trim();
	if (value.length > 2048 || !/^https:\/\/[^/]/i.test(value) || /[\s\\]/.test(value)) return;
	let url: URL;
	try {
		url = new URL(value);
	} catch {
		return;
	}
	if (
		url.href.length > 2048 ||
		!isHandle(url.hostname) ||
		url.username ||
		url.password ||
		url.port ||
		/(?:^|\.)(?:localhost|local|internal|lan|onion|nip\.io|sslip\.io|xip\.io)$/.test(
			url.hostname
		) ||
		url.protocol !== 'https:' ||
		url.search ||
		url.hash ||
		/https?:\/\//i.test(url.pathname) ||
		/(?:^|\.)(?:evite\.com|partiful\.com|calendar\.google\.com|icloud\.com|zoom\.us|meet\.google\.com|teams\.microsoft\.com)$/.test(
			url.hostname
		)
	)
		return;
	let path: string;
	try {
		path = decodeURIComponent(url.pathname);
	} catch {
		return;
	}
	if (
		/[\\?#%]|(?:^|[/.=_-])(?:invite\w*|private|secret|token|password|auth|join|register|signup|access|icalendar\.php)(?:[/.=_-]|$)|[a-z0-9]{32,}/i.test(
			path
		)
	)
		return;
	return url.href;
}

/** Native event references belong to the live card, never the importer. */
export function externalEventLink(raw: string) {
	const href = publicLink(raw);
	if (!href) return;
	const url = new URL(href);
	if (url.pathname === '/' || /^(?:www\.)?(?:atmo\.rsvp|smokesignal\.events)$/.test(url.hostname))
		return;
	return href;
}

const text = (value: unknown, max: number) =>
	typeof value === 'string' && value.trim().length <= max ? value.trim() : '';
const instant = (value: unknown) => {
	const date = text(value, 40);
	return /^\d{4}-\d\d-\d\dT\d\d:\d\d(?::\d\d(?:\.\d+)?)?Z$/.test(date) &&
		Number.isFinite(Date.parse(date))
		? date
		: '';
};

export function pageEvent(value: unknown): PageEvent | undefined {
	const data = value as Partial<PageEvent> | undefined;
	const name = text(data?.name, 250);
	const startsAt = instant(data?.startsAt);
	const timezone = zone(data?.timezone);
	if (!name || !startsAt || !timezone) return;
	const endsAt = instant(data?.endsAt);
	const location = text(data?.location, 300);
	const source = externalEventLink(text(data?.source, 2048));
	const tickets = publicLink(text(data?.tickets, 2048));
	if (
		(data?.endsAt && (!endsAt || Date.parse(endsAt) <= Date.parse(startsAt))) ||
		(data?.source && !source) ||
		(data?.tickets && !tickets) ||
		(data?.location && !location)
	)
		return;
	return {
		name,
		startsAt,
		timezone,
		...(endsAt && { endsAt }),
		...(location && { location }),
		...(source && { source }),
		...(tickets && { tickets })
	};
}

export function snapshotOf(node: Pick<PageNode, 'style' | 'content'>) {
	if (
		node.content?.$type !== 'page.atmo.content#link' &&
		node.content?.$type !== 'page.atmo.content#text'
	)
		return;
	const saved = (node.style as { pageEvent?: { version?: number; cover?: { image?: unknown } } })
		?.pageEvent;
	if (saved?.version !== 1) return;
	const event = pageEvent(saved);
	if (!event) return;
	return {
		event,
		cover: blobRef(saved.cover?.image) ? (saved.cover?.image as BlobRef) : undefined
	};
}
