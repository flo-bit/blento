export type Pin = { lat: string; lon: string; zoom: number; name?: string };
export type Place = Pin & { label: string };
export const invalidPlace = 'Enter a city or public place (2 to 120 characters).';

export function placeQuery(value: unknown) {
	if (typeof value !== 'string' || value.length > 120 || /[\p{Cc}\p{Cf}@<>:/\\]/u.test(value))
		return;
	const query = value.trim().replace(/\s+/gu, ' ').normalize('NFC');
	if (query.length >= 2 && /\p{L}/u.test(query)) return query;
}

function coordinate(value: unknown, limit: number) {
	if (typeof value !== 'string' && typeof value !== 'number') return;
	const text = String(value);
	if (/^-?\d+(\.\d+)?$/.test(text) && text.length <= 32 && Math.abs(Number(value)) <= limit)
		return text;
}
export function pinFrom(data: Record<string, unknown>): Pin | undefined {
	const lat = coordinate(data.lat, 90),
		lon = coordinate(data.lon, 180);
	if (!lat || !lon) return;
	const zoom = Number(data.zoom);
	return {
		lat,
		lon,
		zoom: data.zoom != null && Number.isInteger(zoom) && zoom >= 0 && zoom <= 22 ? zoom : 1,
		name: typeof data.name === 'string' ? data.name : undefined
	};
}

export function resultFrom(data: unknown): Place | undefined {
	if (!data || typeof data !== 'object') return;
	const record = data as Record<string, unknown>;
	const label =
		typeof record.display_name === 'string' ? record.display_name.trim().slice(0, 300) : '';
	const name = label.split(',')[0].trim();
	const zoom =
		(
			{
				continent: 2,
				country: 5,
				state: 7,
				county: 9,
				city: 11,
				town: 12,
				village: 13,
				suburb: 13,
				neighbourhood: 14
			} as Record<string, number>
		)[String(record.addresstype ?? record.type)] ?? 15;
	const pin = pinFrom({ ...record, name, zoom });
	if (name && pin) return { ...pin, label };
}
