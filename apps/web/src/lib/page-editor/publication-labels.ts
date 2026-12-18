export type Publication = { uri: string; name: string; url?: string };

/** Many accounts have several publications with one name (a blog on each platform).
 * Add the address, or else the record key, so each choice can be told apart. */
export function publicationLabels(list: Publication[]) {
	const seen = new Map<string, number>();
	for (const p of list) seen.set(p.name, (seen.get(p.name) ?? 0) + 1);
	return list.map((p) => {
		if ((seen.get(p.name) ?? 0) < 2) return { ...p, label: p.name };
		let where = p.uri.split('/').pop() ?? '';
		try {
			if (p.url) {
				const url = new URL(p.url);
				where = (url.host + url.pathname).replace(/\/$/, '');
			}
		} catch {
			// Keep the record key.
		}
		return { ...p, label: `${p.name} (${where})` };
	});
}
