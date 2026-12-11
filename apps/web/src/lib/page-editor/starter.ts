// Only suggest links explicitly present in an existing public profile. No external requests.
export function profileLinks(handle?: string, description?: string) {
	const links = new Set<string>();
	if (
		handle &&
		handle.includes('.') &&
		!handle.endsWith('.invalid') &&
		/^[a-z0-9.-]+$/i.test(handle)
	)
		links.add(`https://bsky.app/profile/${handle}`);
	for (const raw of description?.match(/https?:\/\/[^\s<>"']+/gi) ?? []) {
		try {
			const url = new URL(raw.replace(/[.,;!?)]+$/, ''));
			if (!url.username && !url.password && url.hostname.includes('.')) links.add(url.href);
		} catch {
			/* Ignore incomplete URLs. */
		}
		if (links.size === 4) break;
	}
	return [...links];
}
