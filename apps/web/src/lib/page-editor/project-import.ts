import { webUrl } from '../page/projects.ts';

/** Guest import is offline. Keep the pasted order and use the hostname as the initial name. */
export function pastedAddresses(text: string, max = 12): string[] | null {
	const parts = text.trim().split(/\s+/).filter(Boolean);
	if (!parts.length || parts.length > max) return null;
	const out: string[] = [];
	for (const part of parts) {
		const raw = /^[a-z][a-z\d+.-]*:/i.test(part) ? part : `https://${part}`;
		const url = webUrl(raw);
		if (!url || !new URL(url).hostname.includes('.')) return null;
		if (!out.includes(url)) out.push(url);
	}
	return out;
}
