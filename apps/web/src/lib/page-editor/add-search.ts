// What a line typed or pasted into the Add search field means, apart from a card name.
import { toUri } from '@atmo-dev/kit/page';
import { buttonAddress } from './button-address.ts';
import { pastedLinks } from './paste-links.ts';

export interface TypedLinks {
	links: string[];
	/** Written without a scheme (example.com), so it may also be a card name (plyr.fm). */
	bare: boolean;
}

const domain = /^(?:[a-z0-9](?:[a-z0-9-]*[a-z0-9])?\.)+[a-z]{2,}(?::\d+)?(?:[/?#]\S*)?$/i;

function address(part: string): string | null {
	if (/^(https?|at):\/\//i.test(part)) return pastedLinks(part) ? part : null;
	if (!domain.test(part) || part.includes('\\')) return null;
	return toUri(part) ?? null;
}

/**
 * The addresses in the field: a list of links (separated by spaces, new lines, or commas
 * before a scheme), addresses without a scheme, or the links inside a sentence.
 */
export function typedLinks(input: string): TypedLinks | null {
	const text = input.trim().replace(/\s*[,;]\s*(?=(?:https?|at):\/\/)/gi, ' ');
	if (!text) return null;
	const parts = text.split(/\s+/);
	const links = parts.map(address);
	if (links.every((link) => link !== null))
		return { links: links as string[], bare: parts.some((part) => !part.includes('://')) };
	// A sentence around links (“my site: https://example.com.”). Only full addresses count.
	const found = (text.match(/https?:\/\/[^\s<>"'`]+/gi) ?? [])
		.map((link) => link.replace(/[.,;:!?)\]}]+$/, ''))
		.filter((link) => pastedLinks(link));
	return found.length ? { links: found, bare: false } : null;
}

/** A lone email address or international phone number: a button, never a web link. */
export function contactAddress(input: string): { href: string; kind: 'Email' | 'Phone' } | null {
	const value = input.trim();
	if (!value || /^[a-z][a-z0-9+.-]*:/i.test(value)) return null;
	const href = buttonAddress(value);
	if (href?.startsWith('mailto:')) return { href, kind: 'Email' };
	if (href?.startsWith('tel:')) return { href, kind: 'Phone' };
	return null;
}

/** “Link, Link, YouTube” as “2 × Link, YouTube”, in first-seen order. */
export function countNames(names: string[]): string {
	const counts = new Map<string, number>();
	for (const name of names) counts.set(name, (counts.get(name) ?? 0) + 1);
	return [...counts].map(([name, count]) => (count > 1 ? `${count} × ${name}` : name)).join(', ');
}
