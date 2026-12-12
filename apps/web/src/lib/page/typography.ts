/** Optional site/page theme fields. Missing values keep each component's native rhythm. */
export const typeOptions = {
	headingTracking: ['tight', 'regular', 'open'],
	bodyLeading: ['compact', 'relaxed', 'airy'],
	textMeasure: ['narrow', 'medium', 'wide'],
	buttonStyle: ['solid', 'outline', 'print']
} as const;
export type TypeSetting = keyof typeof typeOptions;
export type TypeChoices = { [K in TypeSetting]?: (typeof typeOptions)[K][number] };

export function typeChoice<K extends TypeSetting>(key: K, value: unknown): TypeChoices[K] {
	return typeOptions[key].find((item) => item === value) as TypeChoices[K];
}

export function readType(site: unknown, page?: unknown): TypeChoices {
	function read<K extends TypeSetting>(key: K) {
		const field = (theme: unknown) =>
			typeChoice(key, (theme as Record<string, unknown> | null)?.[key]);
		return field(page) ?? field(site);
	}
	return {
		headingTracking: read('headingTracking'),
		bodyLeading: read('bodyLeading'),
		textMeasure: read('textMeasure'),
		buttonStyle: read('buttonStyle')
	};
}

export function typeAttributes(site: unknown, page?: unknown): Record<string, string> {
	const { headingTracking, bodyLeading, textMeasure, buttonStyle } = readType(site, page);
	return {
		...(headingTracking && { 'data-heading-tracking': headingTracking }),
		...(bodyLeading && { 'data-body-leading': bodyLeading }),
		...(textMeasure && { 'data-text-measure': textMeasure }),
		...(buttonStyle && { 'data-button-style': buttonStyle })
	};
}
