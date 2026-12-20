/**
 * Sport activities in the `space.for-my.activity` format (https://www.for-my.space/docs/lexicon),
 * as the for-my cards draw them. People edit their own records, so every field is checked and only
 * what the cards show is kept. Pure: no network, no clock.
 */
export const FOR_MY_COLLECTION = 'space.for-my.activity';
export const FOR_MY = 'https://www.for-my.space';

const DECIMAL = /^\d{1,9}(\.\d{1,6})?$/;
const AT_URI = /^at:\/\/([^/]+)\/([^/]+)\/([^/]+)$/;
const SPORT = /^[a-z][a-z0-9_]{0,31}$/;
const HTTPS = /^https:\/\/[^\s/?#]+\/\S*$/;

export type Units = 'km' | 'mi';

export interface Activity {
	uri?: string;
	sport: string;
	title?: string;
	/** Epoch ms. */
	start: number;
	/** Minutes east of UTC where it happened; absent for a day-precision start. */
	offset?: number;
	dayOnly: boolean;
	/** Metres. */
	distance?: number;
	/** Seconds. */
	movingTime?: number;
	/** Seconds. */
	elapsedTime?: number;
	officialTimeMs?: number;
	/** Metres. */
	elevationGain?: number;
	/** [lat, lng] pairs. */
	route?: [number, number][];
	/** `createdWith.clientId`: the writing app's OAuth client metadata URL. Self-declared. */
	clientId?: string;
	/** The writing app, once its metadata was read and checked (`client.ts`). */
	client?: import('./client.ts').ForMyClient;
}

type Data = Record<string, unknown>;
const obj = (value: unknown): Data =>
	value && typeof value === 'object' && !Array.isArray(value) ? (value as Data) : {};
const int = (value: unknown, max: number) =>
	Number.isInteger(value) && (value as number) >= 0 && (value as number) <= max
		? (value as number)
		: undefined;
const decimal = (value: unknown, max: number) => {
	if (typeof value !== 'string' || !DECIMAL.test(value)) return undefined;
	const number = Number(value);
	return number <= max ? number : undefined;
};

/** A Google encoded polyline (precision 5). Undefined when it is malformed. */
export function decodePolyline(text: string, maxPoints = 2000): [number, number][] | undefined {
	const points: [number, number][] = [];
	let index = 0;
	let lat = 0;
	let lng = 0;
	const next = () => {
		let result = 0;
		let shift = 0;
		let byte: number;
		do {
			if (index >= text.length || shift > 30) return undefined;
			byte = text.charCodeAt(index++) - 63;
			if (byte < 0 || byte > 63) return undefined;
			result |= (byte & 0x1f) << shift;
			shift += 5;
		} while (byte >= 0x20);
		return result & 1 ? ~(result >> 1) : result >> 1;
	};
	while (index < text.length) {
		const dLat = next();
		const dLng = next();
		if (dLat === undefined || dLng === undefined) return undefined;
		lat += dLat;
		lng += dLng;
		if (Math.abs(lat) > 9_000_000 || Math.abs(lng) > 18_000_000) return undefined;
		points.push([lat / 1e5, lng / 1e5]);
		if (points.length > maxPoints) return undefined;
	}
	return points;
}

/** One activity record's value; undefined when it is not one the cards can show. */
export function readActivity(value: unknown, uri?: unknown): Activity | undefined {
	const record = obj(value);
	const sport = typeof record.sport === 'string' ? record.sport.toLowerCase() : '';
	const start = typeof record.startedAt === 'string' ? Date.parse(record.startedAt) : NaN;
	if (!SPORT.test(sport) || !Number.isFinite(start)) return undefined;
	const dayOnly = record.startedAtPrecision === 'day';
	const offset =
		!dayOnly && Number.isInteger(record.utcOffsetMinutes)
			? Math.max(-720, Math.min(840, record.utcOffsetMinutes as number))
			: undefined;
	const title =
		typeof record.title === 'string' ? record.title.trim().slice(0, 200) || undefined : undefined;
	const route =
		typeof record.polyline === 'string' && record.environment !== 'virtual'
			? decodePolyline(record.polyline)
			: undefined;
	const activity: Activity = {
		sport,
		title,
		start,
		offset,
		dayOnly,
		distance: decimal(record.distance, 10_000_000),
		movingTime: int(record.movingTime, 10_000_000),
		elapsedTime: int(record.elapsedTime, 10_000_000),
		officialTimeMs: int(record.officialTimeMs, 10_000_000_000),
		elevationGain: decimal(record.elevationGain, 100_000),
		route: route && route.length > 1 ? route : undefined
	};
	if (typeof uri === 'string' && AT_URI.test(uri)) activity.uri = uri;
	const clientId = obj(record.createdWith).clientId;
	if (typeof clientId === 'string' && clientId.length <= 2048 && HTTPS.test(clientId))
		activity.clientId = clientId;
	for (const key of Object.keys(activity) as (keyof Activity)[])
		if (activity[key] === undefined) delete activity[key];
	return activity;
}

/** Records as a list read returns them (`{ uri, value }`), newest start first. */
export function readActivities(records: unknown): Activity[] {
	if (!Array.isArray(records)) return [];
	return records
		.flatMap((entry) => {
			const activity = readActivity(obj(entry).value, obj(entry).uri);
			return activity ? [activity] : [];
		})
		.sort((a, b) => b.start - a.start);
}

const SPORTS: Record<string, string> = {
	run: 'Run',
	ride: 'Ride',
	swim: 'Swim',
	walk: 'Walk',
	hike: 'Hike',
	rowing: 'Row',
	strength: 'Strength',
	other: 'Activity'
};
export const sportName = (sport: string) =>
	SPORTS[sport] ?? sport[0].toUpperCase() + sport.slice(1).replaceAll('_', ' ');

/** How fast is told: time per distance on foot and in water, speed otherwise. */
export function paceKind(sport: string): 'pace' | 'swim' | 'speed' {
	if (sport === 'swim') return 'swim';
	return sport === 'run' || sport === 'walk' || sport === 'hike' ? 'pace' : 'speed';
}

const METRES = { km: 1000, mi: 1609.344 } as const;
const FEET = 0.3048;
const YARDS = 0.9144;
const number = (value: number, digits: number) =>
	value.toLocaleString('en-US', { minimumFractionDigits: digits, maximumFractionDigits: digits });

/** `12.4 km`, `126 km`; a swim in metres or yards. */
export function formatDistance(metres: number, units: Units, sport?: string) {
	if (sport === 'swim')
		return units === 'mi'
			? `${number(Math.round(metres / YARDS), 0)} yd`
			: `${number(Math.round(metres), 0)} m`;
	const value = metres / METRES[units];
	return `${number(value, value >= 100 ? 0 : value >= 10 ? 1 : 2)} ${units}`;
}

/** `1:02:10`, `48:03`; `withHours` keeps `0:48:03` aligned with longer ones. */
export function formatDuration(seconds: number, withHours = false) {
	const s = Math.round(seconds);
	const h = Math.floor(s / 3600);
	const m = Math.floor((s % 3600) / 60);
	const rest = String(s % 60).padStart(2, '0');
	return h || withHours ? `${h}:${String(m).padStart(2, '0')}:${rest}` : `${m}:${rest}`;
}

/** `4h 12m`, `48m`: a total. */
export function formatTotal(seconds: number) {
	const minutes = Math.round(seconds / 60);
	const h = Math.floor(minutes / 60);
	return h ? `${h}h ${String(minutes % 60).padStart(2, '0')}m` : `${minutes}m`;
}

export function formatElevation(metres: number, units: Units) {
	return units === 'mi'
		? `${number(Math.round(metres / FEET), 0)} ft`
		: `${number(Math.round(metres), 0)} m`;
}

/** The time a result is told in: the official one, else moving, else elapsed (seconds). */
export function timeOf(activity: Activity): number | undefined {
	if (activity.officialTimeMs !== undefined) return activity.officialTimeMs / 1000;
	return activity.movingTime ?? activity.elapsedTime;
}

/** `5:01 /km`, `28.4 km/h`, `1:52 /100m`; undefined without both a distance and a time. */
export function formatPace(activity: Activity, units: Units): string | undefined {
	const seconds = timeOf(activity);
	const metres = activity.distance;
	if (!seconds || !metres) return undefined;
	const kind = paceKind(activity.sport);
	if (kind === 'swim') {
		const per = units === 'mi' ? 100 * YARDS : 100;
		return `${formatDuration((seconds * per) / metres)} /100${units === 'mi' ? 'yd' : 'm'}`;
	}
	if (kind === 'pace') return `${formatDuration((seconds * METRES[units]) / metres)} /${units}`;
	const speed = metres / METRES[units] / (seconds / 3600);
	return `${number(speed, 1)} ${units === 'mi' ? 'mph' : 'km/h'}`;
}

const dateFormat = new Intl.DateTimeFormat('en-US', {
	weekday: 'short',
	month: 'short',
	day: 'numeric',
	year: 'numeric',
	timeZone: 'UTC'
});
/** The day it happened, where it happened (`Sun, Dec 14, 2026`). The same wherever it is shown. */
export function formatDate(activity: Activity) {
	return dateFormat.format(activity.start + (activity.offset ?? 0) * 60_000);
}

export interface Day {
	/** Local midnight, epoch ms. */
	start: number;
	count: number;
	/** Metres. */
	distance: number;
	/** Seconds. */
	time: number;
}

export interface Week {
	count: number;
	distance: number;
	time: number;
	elevation: number;
	/** Oldest first; the last is today. */
	days: Day[];
}

/** Totals of the 7 days ending today, by the local calendar of the clock `now` is read on. */
export function lastSevenDays(activities: readonly Activity[], now: number): Week {
	const days: Day[] = [];
	const today = new Date(now);
	today.setHours(0, 0, 0, 0);
	for (let i = 6; i >= 0; i--) {
		const day = new Date(today);
		day.setDate(today.getDate() - i);
		days.push({ start: day.getTime(), count: 0, distance: 0, time: 0 });
	}
	const end = new Date(today);
	end.setDate(today.getDate() + 1);
	const week: Week = { count: 0, distance: 0, time: 0, elevation: 0, days };
	for (const activity of activities) {
		// A day-precision start (noon UTC) belongs to that date wherever it is seen.
		const utc = new Date(activity.start);
		const at = activity.dayOnly
			? new Date(utc.getUTCFullYear(), utc.getUTCMonth(), utc.getUTCDate()).getTime()
			: activity.start;
		if (at < days[0].start || at >= end.getTime()) continue;
		const day = days.findLast((entry) => entry.start <= at)!;
		const time = activity.movingTime ?? activity.elapsedTime ?? 0;
		day.count++;
		day.distance += activity.distance ?? 0;
		day.time += time;
		week.count++;
		week.distance += activity.distance ?? 0;
		week.time += time;
		week.elevation += activity.elevationGain ?? 0;
	}
	return week;
}

/** A riverside loop for examples: a wobbly closed curve around a park. */
const exampleRoute = Array.from({ length: 80 }, (_, i): [number, number] => {
	const t = (i / 79) * Math.PI * 2;
	const r = 1 + 0.25 * Math.sin(3 * t) + 0.1 * Math.cos(5 * t);
	return [48.85 + 0.012 * r * Math.sin(t), 2.33 + 0.02 * r * Math.cos(t) * (1 + 0.3 * Math.sin(t))];
});

/** What a signed-out editor shows in place of the owner's activity. */
export const EXAMPLE_ACTIVITY: Activity = {
	sport: 'run',
	title: 'Sunday long run',
	start: Date.UTC(2026, 11, 13, 8, 30),
	offset: 60,
	dayOnly: false,
	distance: 18_240,
	movingTime: 5_712,
	elevationGain: 142,
	route: exampleRoute
};

/** An example week ending at `now`: what a signed-out editor shows. */
export const EXAMPLE_WEEK = (now: number): Activity[] =>
	(
		[
			[0, 'run', 8_200, 2_520, 60],
			[1, 'ride', 42_500, 5_400, 410],
			[3, 'run', 10_100, 3_060, 85],
			[4, 'swim', 1_800, 2_280, 0],
			[6, 'run', 18_240, 5_712, 142]
		] as const
	).map(([daysAgo, sport, distance, movingTime, elevationGain]) => ({
		sport,
		start: now - daysAgo * 86_400_000,
		dayOnly: false,
		distance,
		movingTime,
		elevationGain
	}));

/** A route as an SVG path in a `size` × `size` box, keeping its shape (equirectangular). */
export function routePath(route: readonly [number, number][], size = 100) {
	const lats = route.map(([lat]) => lat);
	const lngs = route.map(([, lng]) => lng);
	const minLat = Math.min(...lats);
	const maxLat = Math.max(...lats);
	const minLng = Math.min(...lngs);
	const maxLng = Math.max(...lngs);
	const scaleX = Math.cos((((minLat + maxLat) / 2) * Math.PI) / 180);
	const width = (maxLng - minLng) * scaleX;
	const height = maxLat - minLat;
	const span = Math.max(width, height) || 1;
	const k = size / span;
	const dx = (size - width * k) / 2;
	const dy = (size - height * k) / 2;
	const point = ([lat, lng]: [number, number]) =>
		[dx + (lng - minLng) * scaleX * k, dy + (maxLat - lat) * k].map((v) => Math.round(v * 10) / 10);
	const points = route.map(point);
	return {
		d: points.map(([x, y], i) => `${i ? 'L' : 'M'}${x} ${y}`).join(''),
		start: points[0],
		end: points[points.length - 1]
	};
}
