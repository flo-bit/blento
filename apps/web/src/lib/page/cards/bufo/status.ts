/** Bufo statuses (`io.zzstoatzz.status.record`) as the card shows them. */
export type BufoStatus = {
	emoji: string;
	text?: string;
	expires?: string;
	createdAt?: string;
	rkey: string;
};

/** The recent statuses with an emoji, newest first. Which one is active is decided when shown. */
export type BufoStatusData = { statuses: BufoStatus[] } | null;

/**
 * The newest status that has not expired at `now`. Also takes the single status that cached
 * results from before held (`{ emoji, … }`).
 */
export function activeStatus(data: BufoStatusData | BufoStatus | undefined, now: number) {
	const statuses = data && 'statuses' in data ? data.statuses : data ? [data] : [];
	return (
		statuses.find((status) => !status.expires || new Date(status.expires).getTime() > now) ?? null
	);
}
