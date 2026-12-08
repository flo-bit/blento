/**
 * "Upcoming" is decided in the browser (planning/page-cache.md §7.3): the server sends every
 * event, soonest first, so a page renders the same whenever it is rendered, and the cards drop
 * what is over when they are shown.
 */
type Dated = { startsAt?: string; endsAt?: string };

const time = (value: string | undefined) => (value ? Date.parse(value) : NaN);

/** Not over at `now`: it ends later, or has no end and starts later. */
export function isUpcoming(event: Dated, now: number): boolean {
	const ends = time(event.endsAt);
	return Number.isNaN(ends) ? time(event.startsAt) >= now : ends >= now;
}

/** Soonest first, by instant. */
export const bySoonest = (a: Dated, b: Dated) => (time(a.startsAt) || 0) - (time(b.startsAt) || 0);
