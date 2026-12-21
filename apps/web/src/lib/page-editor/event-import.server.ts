import { datetimeLocalToISO } from '@atmo-dev/kit/events-data';
import { articleUrl } from './article-input.ts';
import { fetchPreviewDocument } from '../helpers/link-preview.ts';
import { externalEventLink, pageEvent, publicLink } from '../page/cards/event/snapshot.ts';
import { zone } from '../page/cards/event/invite.ts';

const str = (v: unknown) => (typeof v === 'string' ? v.trim() : '');
const obj = (v: unknown): Record<string, unknown> =>
	v && typeof v === 'object' ? (v as Record<string, unknown>) : {};
const first = (v: unknown) => (Array.isArray(v) ? v[0] : v);
const place = (...parts: unknown[]) => parts.map(str).filter(Boolean).join(', ').slice(0, 300);
function date(raw: unknown, timezone?: string) {
	const value = str(raw);
	if (!/^\d{4}-\d\d-\d\dT\d\d:\d\d(?::\d\d(?:\.\d+)?)?(?:Z|[+-]\d\d:?\d\d)?$/.test(value)) return;
	if (/(Z|[+-]\d\d:?\d\d)$/.test(value)) return new Date(value).toISOString();
	if (timezone) return datetimeLocalToISO(value, timezone);
}
function details(
	name: unknown,
	start: unknown,
	end: unknown,
	tz: unknown,
	location: string,
	ticket?: unknown
) {
	const timezone = zone(tz);
	return pageEvent({
		name: str(name).slice(0, 250),
		startsAt: date(start, timezone),
		endsAt: date(end, timezone),
		timezone: timezone || 'UTC',
		location,
		tickets: publicLink(str(ticket))
	});
}

function calendar(text: string) {
	const blocks = text.replace(/\r?\n[ \t]/g, '').split(/^BEGIN:VEVENT\s*$/im);
	if (blocks.length !== 2 || !/^END:VEVENT\s*$/im.test(blocks[1])) return;
	const fields = new Map<string, { value: string; tz?: string }>();
	const nested: string[] = [];
	for (const line of blocks[1].split(/\r?\n/)) {
		const boundary = /^(BEGIN|END):([\w-]+)$/.exec(line.trim().toUpperCase());
		if (boundary) {
			const [, edge, component] = boundary;
			if (edge === 'BEGIN') nested.push(component);
			else if (component === 'VEVENT' && !nested.length) break;
			else if (nested.pop() !== component) return;
			continue;
		}
		if (nested.length) continue;
		const colon = line.indexOf(':');
		if (colon < 1) continue;
		const [key, ...params] = line.slice(0, colon).split(';');
		const tz = params
			.find((p) => p.startsWith('TZID='))
			?.slice(5)
			.replaceAll('"', '');
		fields.set(key, { value: line.slice(colon + 1).replace(/\\([,;\\])/g, '$1'), tz });
	}
	if (fields.has('CLASS') && fields.get('CLASS')?.value !== 'PUBLIC') return 'private';
	if (
		fields.has('RRULE') ||
		fields.has('RECURRENCE-ID') ||
		fields.get('STATUS')?.value === 'CANCELLED'
	)
		return;
	const when = (key: string) => {
		const field = fields.get(key);
		return date(
			field?.value.replace(/^(\d{4})(\d\d)(\d\d)T(\d\d)(\d\d)(\d\d)(Z?)$/, '$1-$2-$3T$4:$5:$6$7'),
			zone(field?.tz)
		);
	};
	return details(
		fields.get('SUMMARY')?.value,
		when('DTSTART'),
		when('DTEND'),
		fields.get('DTSTART')?.tz,
		place(fields.get('LOCATION')?.value)
	);
}

function structured(text: string) {
	const events: Record<string, unknown>[] = [];
	for (const script of text.split(/<script\b/i, 129).slice(1)) {
		const end = script.indexOf('>');
		if (end < 0 || !/application\/ld\+json/i.test(script.slice(0, end))) continue;
		const json = script.slice(end + 1).split(/<\/script\s*>/i, 1)[0];
		let root: unknown;
		try {
			root = JSON.parse(json);
		} catch {
			continue;
		}
		const values = Array.isArray(root) ? root : [root];
		for (const value of values.slice(0, 64)) {
			const graph = obj(value)['@graph'];
			for (const item of Array.isArray(graph) ? graph.slice(0, 64) : [value]) {
				const data = obj(item);
				if (/^[A-Za-z]*Event$/.test(str(first(data['@type'])))) events.push(data);
			}
		}
	}
	if (events.length !== 1) return;
	const event = events[0];
	if (event.isPrivate === true) return 'private';
	if (/Cancelled|Postponed/i.test(str(event.eventStatus))) return;
	const venue = first(event.location);
	return details(
		event.name,
		event.startDate,
		event.endDate,
		event.timezone,
		place(str(venue) || obj(venue).name, obj(obj(venue).address).addressLocality),
		obj(first(event.offers)).url
	);
}

/** One editor-only, bounded public read. Provider API destinations and parameters
 * are constructed here, never supplied by a page or followed from its markup. */
export async function importEvent(input: string, signal: AbortSignal) {
	const source = externalEventLink(input);
	if (!source || !articleUrl(source)) return;
	const url = new URL(source);
	const host = url.hostname.replace(/^www\./, '');
	const path = url.pathname;
	const api = async (target: string, body?: string) => {
		const { text } = await fetchPreviewDocument(
			target,
			(u, options) =>
				fetch(u, {
					...options,
					...(body && { method: 'POST', body }),
					headers: {
						accept: 'application/json',
						...(body && { 'content-type': 'application/json', 'ra-content-language': 'en' })
					}
				}),
			{ signal, types: new Set(['application/json']), allowed: (hop) => hop.href === target }
		);
		return obj(JSON.parse(text));
	};
	if (host === 'luma.com' || host === 'lu.ma') {
		const slug = /^\/([\w-]+)\/?$/.exec(path)?.[1];
		if (!slug) return;
		const event = obj((await api(`https://api2.luma.com/event/get?event_api_id=${slug}`)).event);
		if ((event.visibility && event.visibility !== 'public') || event.is_private) return 'private';
		const address = obj(event.geo_address_info);
		return details(
			event.name,
			event.start_at,
			event.end_at,
			event.timezone,
			place(address.address, address.city)
		);
	}
	if (host === 'guild.host') {
		const slug = /^\/events\/([\w-]+)\/?$/.exec(path)?.[1];
		if (!slug) return;
		const event = await api(`https://guild.host/api/next/events/${slug}`);
		if (event.isPrivate || event.isUnlisted) return 'private';
		return details(event.name, event.startAt, event.endAt, event.timeZone, '');
	}
	if (host === 'ra.co') {
		const id = /^\/events\/(\d+)\/?$/.exec(path)?.[1];
		if (!id) return;
		const response = await api(
			'https://ra.co/graphql',
			JSON.stringify({
				variables: { id },
				query:
					'query GET_EVENT_DETAIL($id: ID!) { event(id: $id) { title startTime endTime venue { name area { name ianaTimeZone } } } }'
			})
		);
		const event = obj(obj(response.data).event);
		const venue = obj(event.venue);
		const area = obj(venue.area);
		return details(
			event.title,
			event.startTime,
			event.endTime,
			area.ianaTimeZone,
			place(venue.name, area.name)
		);
	}
	const { text, type } = await fetchPreviewDocument(source, fetch, {
		signal,
		allowed: (hop) =>
			!!articleUrl(hop.href) &&
			!!publicLink(hop.href) &&
			hop.hostname.replace(/^www\./, '') === host,
		types: new Set(['text/html', 'application/xhtml+xml', 'text/calendar', 'application/ics'])
	});
	return type === 'text/calendar' || type === 'application/ics' ? calendar(text) : structured(text);
}
