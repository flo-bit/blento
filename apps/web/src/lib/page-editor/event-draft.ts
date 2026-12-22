import { datetimeLocalToISO, isoToDatetimeLocalInTz } from '@atmo-dev/kit/events-data';
import type { PageEvent } from '../page/cards/event/snapshot.ts';

export function eventFields(event?: PageEvent) {
	const timezone = event?.timezone || Intl.DateTimeFormat().resolvedOptions().timeZone;
	return {
		name: event?.name || '',
		timezone,
		startsAt: event ? isoToDatetimeLocalInTz(event.startsAt, timezone) : '',
		endsAt: event?.endsAt ? isoToDatetimeLocalInTz(event.endsAt, timezone) : '',
		venue: event?.location || '',
		tickets: event?.tickets || ''
	};
}

// The picker shows minutes. Keep seconds and the exact side of a DST fold from
// the last accepted dates, not necessarily the event we opened for editing.
export function eventInstant(local: string, timezone: string, previous?: string) {
	if (previous && isoToDatetimeLocalInTz(previous, timezone) === local) return previous;
	const iso = datetimeLocalToISO(local, timezone);
	if (isoToDatetimeLocalInTz(iso, timezone) !== local) throw new Error('Invalid local time');
	return iso;
}
