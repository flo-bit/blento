// The editor is always native. The kill switch and optional DID allowlist govern writes.
export interface AtmoFlags {
	PUBLIC_ATMO_WRITE?: string;
	PUBLIC_ATMO_WRITE_DIDS?: string;
}

/** An unset list allows everyone. A configured but empty list must fail closed. */
export function allowedDids(flags: AtmoFlags): Set<string> | null {
	if (flags.PUBLIC_ATMO_WRITE_DIDS === undefined) return null;
	return new Set(
		flags.PUBLIC_ATMO_WRITE_DIDS.split(',')
			.map((did) => did.trim())
			.filter(Boolean)
	);
}

export function allowed(flags: AtmoFlags, did: string | undefined | null): boolean {
	const list = allowedDids(flags);
	return !!did && (!list || list.has(did));
}

export function canWriteAtmo(flags: AtmoFlags, did: string | undefined | null): boolean {
	return flags.PUBLIC_ATMO_WRITE === '1' && allowed(flags, did);
}
