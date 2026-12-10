/**
 * The switches of the `page.atmo` editor and write path (docs/phase-2.md, "Flags"). Pure, so the
 * server and the browser decide the same way.
 *
 * | Variable                 | Values              | Effect                                               |
 * | ------------------------ | ------------------- | ---------------------------------------------------- |
 * | `PUBLIC_EDITOR`          | `legacy`*, `atmo`,  | Which editor `/<handle>/edit` opens. `v3`: the new   |
 * |                          | `v3`                | editor, for the DIDs in `PUBLIC_ATMO_WRITE_DIDS`     |
 * |                          |                     | only (never for everyone, until spec §6.3 step 2);   |
 * |                          |                     | `?editor=atmo` still opens the atmo one.             |
 * | `PUBLIC_ATMO_WRITE`      | unset*, `1`         | The atmo editor's save writes `page.atmo` records.   |
 * | `PUBLIC_ATMO_WRITE_DIDS` | unset*, `did,did,…` | When set, both of the above apply to these DIDs only |
 *
 * Set but empty means nobody.
 *
 * Everyone else keeps the legacy editor, which writes `app.blento.*` records as before.
 */
export interface AtmoFlags {
	PUBLIC_EDITOR?: string;
	PUBLIC_ATMO_WRITE?: string;
	PUBLIC_ATMO_WRITE_DIDS?: string;
}

/**
 * The allowlist, or null when the variable is not set (everyone is allowed). A variable that is
 * set but names nobody (`""`, `" "`, `","`) is an empty list: a typo must not open this to all.
 */
export function allowedDids(flags: AtmoFlags): Set<string> | null {
	if (flags.PUBLIC_ATMO_WRITE_DIDS === undefined) return null;
	return new Set(
		flags.PUBLIC_ATMO_WRITE_DIDS.split(',')
			.map((did) => did.trim())
			.filter(Boolean)
	);
}

const allowed = (flags: AtmoFlags, did: string | undefined | null) => {
	const list = allowedDids(flags);
	return !list || (!!did && list.has(did));
};

export type EditorKind = 'legacy' | 'atmo' | 'v3';

/**
 * Which editor this account gets. With `PUBLIC_EDITOR=v3` an allowlisted account gets v3, and the
 * current page.atmo editor when it asks for it (`?editor=atmo`, spec §6.3 step 1).
 */
export function editorFor(
	flags: AtmoFlags,
	did: string | undefined | null,
	asked?: string | null
): EditorKind {
	if (!allowed(flags, did)) return 'legacy';
	if (flags.PUBLIC_EDITOR === 'v3') {
		// v3 needs a DID list for now: without one, nobody gets it (the atmo editor instead).
		if (!allowedDids(flags)) return 'atmo';
		return asked === 'atmo' ? 'atmo' : 'v3';
	}
	return flags.PUBLIC_EDITOR === 'atmo' ? 'atmo' : 'legacy';
}

/** Whether this account may write `page.atmo.site` and `page.atmo.page` records. */
export function canWriteAtmo(flags: AtmoFlags, did: string | undefined | null): boolean {
	return flags.PUBLIC_ATMO_WRITE === '1' && allowed(flags, did);
}
