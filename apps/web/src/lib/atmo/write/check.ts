/**
 * What a `page.atmo` record must pass before it is written (docs/phase-2.md, "Write step":
 * validate). Pure, and run twice: in the browser before the save starts, and on the server before
 * every `putRecord`, so nothing reaches a repository that only the browser checked.
 *
 * - `validateRecord()`: the lexicon, plus the rules a lexicon cannot express.
 * - The page budget: 500 kB and 1,000 nodes.
 * - Link schemes: `https`, `http`, `mailto`, `tel`, `data:text/vcard` on a link, and AT URIs
 *   where the format allows them. A link may also keep an app link (`bitchat://…`, see
 *   `appLinkUri`), which renderers show as text. Nothing else is stored.
 * - No placeholder tile URI (`TILES`): those records are not published.
 * - The records point at each other within one repository.
 */
import {
	PAGE_BUDGET,
	appLinkUri,
	countNodes,
	isPlaceholderTile,
	recordBytes,
	validateRecord,
	type Issue
} from '@blento/atmo-page';

type Data = Record<string, unknown>;
const SITE = 'page.atmo.site';
const PAGE = 'page.atmo.page';
const obj = (value: unknown): Data => (value && typeof value === 'object' ? (value as Data) : {});

const WEB = new Set(['https:', 'http:']);
const LINK = new Set(['https:', 'http:', 'mailto:', 'tel:']);
const AT_URI = /^at:\/\/[^/\s]+(\/[^/\s]+){0,2}$/;

function scheme(uri: string): string | undefined {
	try {
		return new URL(uri).protocol;
	} catch {
		return undefined;
	}
}

/**
 * Whether a link-like URI may be stored. `vcard`: a contact card link; `at`: an AT URI; `app`: an
 * app link that is shown, never opened (exactly what `migrate()` keeps).
 */
export function isSafeUri(
	value: unknown,
	allow: { vcard?: boolean; at?: boolean; app?: boolean } = {}
): boolean {
	if (typeof value !== 'string') return false;
	if (allow.at && AT_URI.test(value)) return true;
	if (allow.vcard && /^data:text\/vcard[;,]/i.test(value)) return true;
	if (allow.app && appLinkUri(value) === value) return true;
	const protocol = scheme(value.trim());
	return !!protocol && LINK.has(protocol);
}

function nodeIssues(node: Data, path: string, issues: Issue[]): void {
	const content = obj(node.content);
	const unsafe = (field: string) =>
		issues.push({ path: `${path}.${field}`, message: `unsafe link in node ${String(node.id)}` });
	switch (content.$type) {
		case 'page.atmo.content#link':
			// A link may point at a page of a site (an AT URI) or carry a contact card.
			if (!isSafeUri(content.uri, { vcard: true, at: true, app: true })) unsafe('content.uri');
			break;
		case 'page.atmo.content#embed':
			if (typeof content.uri !== 'string' || !WEB.has(scheme(content.uri) ?? '')) {
				unsafe('content.uri');
			}
			break;
		case 'page.atmo.content#tile':
			if (isPlaceholderTile(content.uri)) {
				issues.push({
					path: `${path}.content.uri`,
					message: `node ${String(node.id)} holds a tile that is not published yet`
				});
			}
			break;
	}
	const fallback = obj(node.fallback);
	if (fallback.uri !== undefined && !isSafeUri(fallback.uri)) unsafe('fallback.uri');
	if (Array.isArray(node.children)) {
		node.children.forEach((child, index) =>
			nodeIssues(obj(child), `${path}.children.${index}`, issues)
		);
	}
}

/** Issues of one page record; empty when it may be written. `did` is the repository it goes to. */
export function pageIssues(value: unknown, did: string): Issue[] {
	const issues = validateRecord(value);
	if (issues.length) return issues;
	const page = value as Data;
	if (page.site !== `at://${did}/${SITE}/self`) {
		issues.push({ path: 'site', message: 'the page must belong to this account’s site' });
	}
	const bytes = recordBytes(page);
	const nodes = countNodes(page as never);
	if (bytes > PAGE_BUDGET.bytes) {
		issues.push({
			path: '',
			message: `the page is too large (${Math.ceil(bytes / 1000)} kB of ${PAGE_BUDGET.bytes / 1000} kB)`
		});
	}
	if (nodes > PAGE_BUDGET.nodes) {
		issues.push({
			path: '',
			message: `the page has too many cards (${nodes} of ${PAGE_BUDGET.nodes})`
		});
	}
	(Array.isArray(page.sections) ? page.sections : []).forEach((node, index) =>
		nodeIssues(obj(node), `sections.${index}`, issues)
	);
	return issues;
}

/** Issues of the site record; empty when it may be written. */
export function siteIssues(value: unknown, did: string): Issue[] {
	const issues = validateRecord(value);
	if (issues.length) return issues;
	const site = value as Data;
	if (!String(site.home).startsWith(`at://${did}/${PAGE}/`)) {
		issues.push({ path: 'home', message: 'the home page must be in this account’s repository' });
	}
	if (site.canonicalUrl !== undefined && !WEB.has(scheme(String(site.canonicalUrl)) ?? '')) {
		issues.push({ path: 'canonicalUrl', message: 'unsafe canonical URL' });
	}
	(Array.isArray(site.navigation) ? site.navigation : []).forEach((item, index) => {
		const uri = obj(item).uri;
		if (!isSafeUri(uri, { at: true })) {
			issues.push({ path: `navigation.${index}.uri`, message: 'unsafe navigation link' });
		}
	});
	return issues;
}

/** Issues of a record of either collection. */
export function recordIssues(collection: string, value: unknown, did: string): Issue[] {
	if (obj(value).$type !== collection) {
		return [{ path: '$type', message: `not a ${collection} record` }];
	}
	if (collection === PAGE) return pageIssues(value, did);
	if (collection === SITE) return siteIssues(value, did);
	return [{ path: '$type', message: `not a page.atmo record: ${collection}` }];
}

// ---------------------------------------------------------------------------------------------
// SVG

/**
 * Whether these bytes may become an `image/svg+xml` blob. An SVG image is only ever shown through
 * `<img>`, where nothing in it runs; this is the second line: the write step never turns bytes
 * with script, event handlers, embedded documents or outside references into an SVG blob.
 */
export function isSafeSvg(text: string): boolean {
	if (!/<svg[\s>]/i.test(text)) return false;
	if (/<!ENTITY|<!DOCTYPE[^>]*\[/i.test(text)) return false;
	// With any namespace prefix: `<s:script>` is a script when `s` is bound to SVG or XHTML.
	if (
		/<\s*(?:[^\s<>/:="']+:)?(script|foreignObject|iframe|object|embed|handler|listener|set|animate\w*)\b/i.test(
			text
		)
	)
		return false;
	// No XHTML elements at all, under whatever prefix (or as the default namespace).
	const decoded = text.replace(/&#(x[0-9a-f]+|\d+);?/gi, (_ref, code: string) => {
		const point = code[0].toLowerCase() === 'x' ? parseInt(code.slice(1), 16) : Number(code);
		return point <= 0x10ffff ? String.fromCodePoint(point) : '';
	});
	if (/xmlns(?::[^\s=]+)?\s*=\s*(["'])\s*http:\/\/www\.w3\.org\/1999\/xhtml/i.test(decoded)) {
		return false;
	}
	if (/\son[a-z]+\s*=/i.test(text)) return false;
	if (/(javascript|vbscript)\s*:/i.test(text.replace(/&#x?[0-9a-f]+;?|\s/gi, ''))) return false;
	// References leave the file only as fragments or embedded images.
	for (const match of text.matchAll(/(?:xlink:)?href\s*=\s*(["'])(.*?)\1/gis)) {
		const target = match[2].trim();
		if (!/^(#|data:image\/(png|jpeg|gif|webp);)/i.test(target)) return false;
	}
	for (const match of text.matchAll(/url\(\s*(["']?)(.*?)\1\s*\)/gis)) {
		if (!match[2].trim().startsWith('#')) return false;
	}
	if (/@import/i.test(text)) return false;
	return true;
}
