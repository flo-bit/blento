export type HeaderLayout = 'bar' | 'center' | 'rail' | 'floating' | 'none';
export interface HeaderLook {
	layout: HeaderLayout;
	fade?: boolean;
}

/** No preference (including a future layout) uses the original profile + navigation. */
export function readHeader(theme: unknown): HeaderLook | undefined {
	const header = (theme as { header?: Record<string, unknown> } | null)?.header;
	const layout = header?.layout;
	if (
		layout !== 'bar' &&
		layout !== 'center' &&
		layout !== 'rail' &&
		layout !== 'floating' &&
		layout !== 'none'
	)
		return;
	return header?.fade === true ? { layout, fade: true } : { layout };
}
