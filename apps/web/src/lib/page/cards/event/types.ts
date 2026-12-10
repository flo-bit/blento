/** A `community.lexicon.calendar.event` as the event cards show it. */
export type EventData = {
	mode: string;
	name: string;
	status: string;
	startsAt: string;
	endsAt?: string;
	description?: string;
	locations?: Array<{
		$type: string;
		address?: {
			locality?: string;
			region?: string;
			country?: string;
		};
	}>;
	media?: Array<{
		alt?: string;
		role?: string;
		content?: {
			$type: 'blob';
			ref: {
				$link: string;
			};
			mimeType?: string;
		};
		aspect_ratio?: {
			width: number;
			height: number;
		};
	}>;
	facets?: Array<{
		index: { byteStart: number; byteEnd: number };
		features: Array<{ $type: string; [key: string]: unknown }>;
	}>;
	uris?: Array<{
		uri: string;
		name?: string;
	}>;
	url?: string;
};
