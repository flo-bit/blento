import {
	type ResourceUri,
	isCanonicalResourceUri,
	isDid,
	isHandle,
	parseCanonicalResourceUri
} from '@atcute/lexicons/syntax';
import { parseSafeUrl } from '../helpers/ssrf.ts';

// Like the public source reader, require a named host and the default port. Check every
// redirect and discovered alternate too, not just the address entered in the picker.
const local =
	/(?:^|\.)(?:localhost|local|internal|home\.arpa|lan|test|invalid|onion|nip\.io|sslip\.io|xip\.io|localtest\.me|lvh\.me|vcap\.me|traefik\.me|local\.gd|lacolhost\.com)$/i;
const embeddedIp = /(?:^|[.-])\d{1,3}([.-])\d{1,3}\1\d{1,3}\1\d{1,3}(?:$|[.-])/;

export function articleUrl(raw: string): URL | undefined {
	if (raw.length > 2048 || !/^https?:\/\/[^/]/i.test(raw) || /[\s\\]/.test(raw)) return;
	try {
		const url = parseSafeUrl(raw);
		if (
			url.username ||
			url.password ||
			url.port ||
			url.href.length > 2048 ||
			!isHandle(url.hostname) ||
			local.test(url.hostname) ||
			embeddedIp.test(url.hostname)
		)
			return;
		return url;
	} catch {
		return;
	}
}

export function documentUri(value: string): value is ResourceUri {
	return (
		isCanonicalResourceUri(value) &&
		parseCanonicalResourceUri(value).collection === 'site.standard.document'
	);
}

/** Never submit or save private subscription, share or signed image addresses. */
export function canDiscover(url: URL) {
	let path: string;
	try {
		path = decodeURIComponent(url.pathname);
	} catch {
		return false;
	}
	const keys = [...url.searchParams.keys(), ...new URLSearchParams(url.hash.slice(1)).keys()];
	return (
		!keys.some((key) =>
			/(?:token|secret|signature|password|auth|key|credential|^sig$|^jwt$|^access$|^sk$|^preview$)/i.test(
				key
			)
		) &&
		!/\/(?:feed\/private|private-feed|subscriber-only|action\/disable_email|private\/feed)(?:\/|$)/i.test(
			path
		)
	);
}

export function publicArticleUrl(value: string) {
	const url = articleUrl(value);
	return url && canDiscover(url) ? url : undefined;
}

/** Never give the third-party feed reader arbitrary query strings (including private feed tokens). */
export function publicFeedUrl(raw: string) {
	const url = publicArticleUrl(raw);
	if (
		!url ||
		(url.search && !/^\?(?:feed=(?:rss2?|atom|rdf)|format=rss|alt=rss)$/i.test(url.search))
	)
		return;
	url.hash = '';
	return url.href;
}

export function publicationUri(value: string) {
	return (
		isCanonicalResourceUri(value) &&
		parseCanonicalResourceUri(value).collection === 'site.standard.publication'
	);
}

export function articleInput(raw: string) {
	const input = raw.trim();
	if (!input || input.length > 2048) return;
	if (documentUri(input)) return { document: input };
	if (publicationUri(input)) return { publication: input };
	if (isDid(input)) return { actor: input };
	const handle = input.replace(/^@/, '').toLowerCase();
	if (
		isHandle(handle) &&
		articleUrl(`https://${handle}`) &&
		(input.startsWith('@') || !blogHost.test(handle))
	) {
		return { actor: handle, href: input.startsWith('@') ? undefined : `https://${handle}/` };
	}
	const url = articleUrl(/^https?:\/\//i.test(input) ? input : `https://${input}`);
	if (!url) return;
	const profile = url.hostname === 'bsky.app' && /^\/profile\/([^/]+)\/?$/.exec(url.pathname)?.[1];
	if (profile && (isDid(profile) || (isHandle(profile) && articleUrl(`https://${profile}`))))
		return { actor: profile, href: url.href };
	return { href: url.href };
}

/** Automatic handoffs must represent one whole address. A single-line input can silently
 * remove line breaks or turn an appended address into another site's path or query. */
export function singleArticleInput(value: string) {
	if (/\s/.test(value) || /(?:https?|at):\/\//i.test(value.replace(/^(?:https?|at):\/\//i, '')))
		return;
	const input = articleInput(value);
	if (input?.href && !canDiscover(new URL(input.href))) return;
	return input;
}

/** Clipboard text is only available synchronously. Match it against the next native edit
 * in the same task, not just the value a single-line input happens to produce. */
export function articlePaste() {
	let pending: { event: ClipboardEvent; raw: string } | undefined;
	let expiry: ReturnType<typeof setTimeout>;
	function clear() {
		clearTimeout(expiry);
		pending = undefined;
	}
	function capture(event: ClipboardEvent & { currentTarget: HTMLInputElement }) {
		clear();
		const field = event.currentTarget;
		if (field.selectionStart !== 0 || field.selectionEnd !== field.value.length) return;
		try {
			const raw = event.clipboardData?.getData('text/plain');
			if (!raw || !singleArticleInput(raw)) return;
			pending = { event, raw };
			expiry = setTimeout(clear, 0);
		} catch {
			// No clipboard access. The user can still submit the field explicitly.
		}
	}
	function matches(edit: Event & { currentTarget: HTMLInputElement }) {
		const paste = pending;
		clear();
		return (
			!!paste &&
			!paste.event.defaultPrevented &&
			edit instanceof InputEvent &&
			edit.inputType === 'insertFromPaste' &&
			!edit.isComposing &&
			(edit.data === null || edit.data === paste.raw) &&
			edit.currentTarget.value === paste.raw
		);
	}
	return { capture, matches, clear };
}

const blogHost =
	/(?:^|\.)(?:leaflet\.pub|pckt\.blog|substack\.com|medium\.com|wordpress\.com|ghost\.io|blogspot\.com|tumblr\.com|beehiiv\.com|dev\.to|hashnode\.(?:dev|com))$/;

/** Local hint only, for the main picker. Pass the original text to ArticleChoices.initialInput
 * on selection. A negative hint does not rule out discovery on a custom domain. */
export function likelyArticleInput(input: string): boolean {
	const parsed = articleInput(input);
	if (parsed?.publication || parsed?.document) return true;
	if (!parsed?.href) return false;
	const url = new URL(parsed.href);
	return (
		blogHost.test(url.hostname) ||
		url.hostname.startsWith('blog.') ||
		/\/(?:blog|articles?|posts?|news|rss|feed|atom)(?:[/.]|$)|\.(?:xml|rss|atom)\/?$/i.test(
			url.pathname
		) ||
		url.searchParams.has('feed')
	);
}
