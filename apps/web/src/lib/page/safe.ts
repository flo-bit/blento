/**
 * The helpers `page/safe-attributes` accepts (planning/page-editor-v3.md §3.5): every `href`,
 * `src` and `style` a view builds from stored data goes through one of these.
 */
import type { BlobRef } from '@atmo-dev/kit/page';
import { safeHttpUrl, safeLinkHref } from '@atmo-dev/kit/urls';
import type { PageViewHost } from './context.ts';

/** A link destination: http(s), root-relative, fragment, mailto or tel; else undefined. */
export const safeHref = (value: unknown): string | undefined => safeLinkHref(value);

/**
 * An image or media source: http(s), `data:image/*` (a drawing or pasted image before upload) or
 * `blob:` (the editor's local file); else undefined.
 */
export function safeSrc(value: unknown): string | undefined {
	if (typeof value !== 'string' || !value) return undefined;
	if (/^data:image\/[a-z0-9.+-]+[;,]/i.test(value) || value.startsWith('blob:')) return value;
	// Checked, not rewritten: the address stays as stored.
	return safeHttpUrl(value) ? value : undefined;
}

const isBlob = (value: unknown): value is BlobRef =>
	!!value && typeof value === 'object' && (value as { $type?: unknown }).$type === 'blob';

/**
 * The URL of an image setting: an editor draft's `objectUrl`, a blob of the site's repository
 * (through the host), or a URL. Unsafe values give undefined.
 */
export function imageSrc(value: unknown, host: PageViewHost): string | undefined {
	if (!value) return undefined;
	const objectUrl = (value as { objectUrl?: unknown }).objectUrl;
	if (objectUrl) return safeSrc(objectUrl);
	if (isBlob(value)) return safeSrc(host.blobUrl(host.did, value));
	return safeSrc(value);
}

const STYLE_VALUE = /^(#[0-9a-f]{3,8}|-?\d+(\.\d+)?(px|rem|%|cqw)?|[a-z-]+)$/i;

/**
 * A `style` attribute from declarations whose values are plain colours, numbers or keywords;
 * anything else is dropped. Empty: ''.
 */
export function cellStyle(declarations: Record<string, string | number | undefined>): string {
	return Object.entries(declarations)
		.filter(([, value]) => value !== undefined && STYLE_VALUE.test(String(value)))
		.map(([name, value]) => `${name}: ${value}`)
		.join('; ');
}

/**
 * A CSS `url()` for an image from data: only an http(s) URL `safeSrc` accepts, with characters
 * that could end the value escaped. Undefined otherwise (the declaration is left out).
 */
export function cssUrl(value: unknown): string | undefined {
	const src = safeSrc(value);
	if (!src || !/^https?:/.test(src)) return undefined;
	return `url(${src.replace(/[()'"\\\s]/g, (c) => `\\${c}`)})`;
}
