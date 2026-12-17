export function pictureHidden(node?: { style?: unknown }) {
	return (node?.style as { hidePicture?: unknown } | undefined)?.hidePicture === true;
}

export type HeaderLayout = 'bar' | 'center' | 'rail' | 'floating' | 'none' | 'classic';
export type ProfileStyle = 'center' | 'compact' | 'hidden';
export interface HeaderLook {
	layout: HeaderLayout;
	fade?: boolean;
	/** Older designs combined the profile and navigation in one masthead. */
	separate?: true;
	profile?: ProfileStyle;
}

/** A strict presentation allowlist. Layout links also use this reader. */
export function readHeader(theme: unknown): HeaderLook | undefined {
	const header = (theme as { header?: Record<string, unknown> } | null)?.header;
	const layout = header?.layout;
	if (
		layout !== 'bar' &&
		layout !== 'center' &&
		layout !== 'rail' &&
		layout !== 'floating' &&
		layout !== 'none' &&
		!(layout === 'classic' && header?.separate === true)
	)
		return;
	const result: HeaderLook = { layout };
	if (header?.fade === true) result.fade = true;
	if (header?.separate === true) {
		result.separate = true;
		const style = header.profile;
		if (style === 'center' || style === 'compact' || style === 'hidden') result.profile = style;
	}
	return result;
}

/** Keep the visible profile when first separating a legacy masthead, including
 * a profile node that was deliberately suppressed by Floating or No header. */
export function profileStyle(look?: HeaderLook): ProfileStyle | undefined {
	if (!look || look.separate) return look?.profile;
	if (look.layout === 'bar') return 'compact';
	if (look.layout === 'center') return 'center';
	if (look.layout === 'none' || look.layout === 'floating') return 'hidden';
}

/** Same slots in the canvas, preview and server HTML. Empty rails take no space. */
export function headerSlots(
	look: HeaderLook | undefined,
	position: 'top' | 'side' | 'none',
	count: number
) {
	const separate = look?.separate;
	const profile = position !== 'none' && look?.profile !== 'hidden';
	const sideProfile = profile && position === 'side' && (!look || separate);
	const rail = look?.layout === 'rail' && (!separate || count > 0);
	return {
		rail,
		side: !!(rail || sideProfile),
		sideProfile: !!sideProfile,
		topProfile: !!(profile && !sideProfile && (!look || separate)),
		profileLayout: (sideProfile
			? 'rail'
			: look?.profile === 'center'
				? 'center'
				: look?.profile === 'compact'
					? 'bar'
					: 'classic') as HeaderLayout
	};
}
