/**
 * The page address to store after a free subdomain is claimed or released.
 *
 * - `undefined` (leave the stored url alone): the url names a custom domain, or nothing changes.
 * - `null`: remove the url (the page.atmo editor: an absent `canonicalUrl` means the host's
 *   own address).
 * - a string: the new url.
 */
export function nextSiteUrl(options: {
	/** The stored url (`app.blento.page.url` or `page.atmo.site.canonicalUrl`). */
	current: string | undefined;
	/** The claimed subdomain's URL, or undefined after a release. */
	claimed: string | undefined;
	/** The address to store when nothing is claimed; undefined: store none. */
	fallback: string | undefined;
	/** Hosts that are this app's own (the canonical site), not an author's domain. */
	ownHosts: string[];
	/** The subdomain root, e.g. `atmo.page`. */
	root: string;
}): string | null | undefined {
	const { current, claimed, fallback, ownHosts, root } = options;
	let host = '';
	try {
		host = new URL(current ?? '').hostname.toLowerCase();
	} catch {
		// no url yet
	}
	// A custom domain keeps precedence over the free address.
	if (host && !ownHosts.includes(host) && host !== root && !host.endsWith(`.${root}`)) {
		return undefined;
	}
	const next = claimed ?? fallback;
	if ((next ?? '') === (current ?? '')) return undefined;
	return next ?? null;
}
