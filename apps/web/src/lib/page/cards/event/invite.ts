/**
 * A `community.lexicon.calendar.event` record as the invitation looks show it. Pure. Times stay
 * in the event's own zone when the record names one; a record without one is shown in the
 * viewer's, which only the browser knows.
 */
import { getEventThumbnail, partsInTz } from '@atmo-dev/kit/events-data';
import type { BlobRef } from '@atmo-dev/kit/page';
import { safeSrc } from '../../safe.ts';

export interface Invite {
	key: string;
	name: string;
	startsAt: string;
	endsAt?: string;
	/** An IANA zone the record names and this runtime knows. */
	timezone?: string;
	venue?: string;
	art?: string;
	cancelled: boolean;
	online: boolean;
	href: string;
}

const obj = (value: unknown): Record<string, unknown> =>
	value && typeof value === 'object' ? (value as Record<string, unknown>) : {};
const str = (value: unknown) => (typeof value === 'string' ? value.trim() : '');

export function zone(value: unknown): string | undefined {
	const name = str(value);
	if (!name || name.length > 64) return undefined;
	try {
		new Intl.DateTimeFormat('en-US', { timeZone: name });
		return name;
	} catch {
		return undefined;
	}
}

/** The place in a few words: a venue's name, else its town and country. */
function venue(locations: unknown): string | undefined {
	for (const entry of Array.isArray(locations) ? locations : []) {
		const location = obj(entry);
		const address = obj(location.address);
		const fields = Object.keys(address).length ? address : location;
		const name = str(location.name) || str(fields.name);
		const town = [str(fields.locality), str(fields.region), str(fields.country)].filter(Boolean);
		const text = [name, ...(name ? town.slice(0, 1) : town)].filter(Boolean).join(', ');
		if (text) return text;
	}
	return undefined;
}

/**
 * `repo` and `rkey` name the record; `blobUrl` turns its picture into an address (the host's).
 * Undefined for a record without a name or a readable start.
 */
export function toInvite(
	value: unknown,
	repo: string,
	rkey: string,
	blobUrl: (did: string, blob: BlobRef) => string | undefined
): Invite | undefined {
	const record = obj(value);
	const name = str(record.name);
	const startsAt = str(record.startsAt);
	if (!name || !repo || !rkey || Number.isNaN(Date.parse(startsAt))) return undefined;
	const endsAt = str(record.endsAt);
	const picture = obj(getEventThumbnail(Array.isArray(record.media) ? record.media : []));
	const blob = obj(picture.content);
	const art =
		blob.$type === 'blob' && typeof obj(blob.ref).$link === 'string'
			? safeSrc(blobUrl(repo, blob as unknown as BlobRef))
			: undefined;
	return {
		key: rkey,
		name,
		startsAt,
		endsAt: Number.isNaN(Date.parse(endsAt)) ? undefined : endsAt,
		timezone: zone(record.timezone),
		venue: venue(record.locations),
		art,
		cancelled: str(record.status).endsWith('#cancelled'),
		online: str(record.mode).endsWith('#virtual'),
		href: `https://atmo.rsvp/p/${repo}/e/${rkey}`
	};
}

/** The repository and record key of an event's AT URI. */
export function parseEventUri(uri: unknown) {
	const match = /^at:\/\/([^/]+)\/[^/]+\/([^/]+)$/.exec(typeof uri === 'string' ? uri : '');
	return match ? { repo: match[1], rkey: match[2] } : null;
}

/** "Sat", "18", "Jun" and the time of day, in `zone` (undefined: where this code runs). */
export function stamp(invite: Invite, zone: string | undefined) {
	const parts = partsInTz(invite.startsAt, zone, {
		weekday: 'short',
		day: 'numeric',
		month: 'short'
	});
	const time = partsInTz(invite.startsAt, zone, {
		hour: 'numeric',
		minute: '2-digit',
		timeZoneName: 'short'
	});
	return {
		weekday: parts.weekday ?? '',
		day: parts.day ?? '',
		month: parts.month ?? '',
		time: `${time.hour}:${time.minute}${time.dayPeriod ? ` ${time.dayPeriod}` : ''}`,
		zone: time.timeZoneName ?? ''
	};
}

/**
 * Where the event stands at `now`: over, under way, or how long until it starts. An event
 * without an end counts as under way for its first two hours. Cancellation is not time.
 */
export function standing(invite: Invite, now: number): string {
	const start = Date.parse(invite.startsAt);
	const end = invite.endsAt ? Date.parse(invite.endsAt) : start + 2 * 3_600_000;
	if (end < now) return 'Ended';
	const minutes = Math.ceil((start - now) / 60_000);
	if (minutes <= 0) return 'Now';
	if (minutes < 60) return `In ${minutes}m`;
	if (minutes < 1440) return `In ${Math.floor(minutes / 60)}h`;
	const days = Math.floor(minutes / 1440);
	return days === 1 ? 'Tomorrow' : `In ${days} days`;
}
