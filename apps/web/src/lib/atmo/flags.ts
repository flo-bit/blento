/**
 * The switches of the editor and the `page.atmo` write path (docs/phase-2.md, "Flags"). Pure, so
 * the server and the browser decide the same way.
 *
 * | Variable                 | Values              | Effect                                                |
 * | ------------------------ | ------------------- | ----------------------------------------------------- |
 * | `PUBLIC_EDITOR`          | `legacy`*, `v3`     | Which editor `/<handle>/edit` opens.                  |
 * | `PUBLIC_ATMO_WRITE`      | unset*, `1`         | v3 writes `page.atmo` records; the server takes them. |
 * | `PUBLIC_ATMO_WRITE_DIDS` | unset*, `did,did,…` | When set, both of the above apply to these DIDs only  |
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

export type EditorKind = 'legacy' | 'v3';

/** Which editor this account gets: v3 with `PUBLIC_EDITOR=v3` and on the allowlist, if there is one. */
export function editorFor(flags: AtmoFlags, did: string | undefined | null): EditorKind {
	return flags.PUBLIC_EDITOR === 'v3' && allowed(flags, did) ? 'v3' : 'legacy';
}

/** Whether this account may write `page.atmo.site` and `page.atmo.page` records. */
export function canWriteAtmo(flags: AtmoFlags, did: string | undefined | null): boolean {
	return flags.PUBLIC_ATMO_WRITE === '1' && allowed(flags, did);
}
