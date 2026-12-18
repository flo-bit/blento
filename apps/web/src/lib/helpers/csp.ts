// Content-Security-Policy, report-only for now. Imported by vite.config.ts (for SvelteKit's `csp`
// option) and by the components that inject the inline scripts below, so keep its imports light.
import type { sveltekit } from '@sveltejs/kit/vite';
import { kitInlineScriptHashes } from '@atmo-dev/kit/csp';

type CspDirectives = NonNullable<
	NonNullable<NonNullable<Parameters<typeof sveltekit>[0]>['csp']>['reportOnly']
>;

/**
 * Applies the page's accent/base colour classes and design tokens before first paint. The body is
 * constant, so the policy can allow it by hash; the values come from the `data-theme` attribute.
 */
export const THEME_SCRIPT =
	'(function(){var d=JSON.parse(document.currentScript.dataset.theme),e=document.documentElement;' +
	'e.classList.add(d.a,d.b);for(var k in d.t)e.style.setProperty("--blento-"+k,d.t[k])})()';

/** mode-watcher's light/dark setup for `defaultMode="system"`, as a constant body (the homepage). */
export const MODE_SCRIPT =
	'(function(){var e=document.documentElement,m=localStorage.getItem("mode-watcher-mode")||"system",' +
	'l=m==="light"||(m==="system"&&matchMedia("(prefers-color-scheme: light)").matches);' +
	'e.classList[l?"remove":"add"]("dark");e.style.colorScheme=l?"light":"dark";' +
	'localStorage.setItem("mode-watcher-mode",m)})()';

/** Light or dark as the system has it, for every other page (SystemMode.svelte). */
export const SYSTEM_MODE_SCRIPT =
	'(function(){var e=document.documentElement,l=matchMedia("(prefers-color-scheme: light)").matches;' +
	'e.classList[l?"remove":"add"]("dark");e.style.colorScheme=l?"light":"dark"})()';

/** Remembers a press on the homepage dock before it is hydrated, for Switcher.svelte to replay. */
export const EARLY_CLICK_SCRIPT =
	'addEventListener("click",function(e){var t=e.target.closest&&e.target.closest("[data-early]");' +
	'if(t&&!window.__dock)window.__early=t.dataset.early},true)';

/** Svelte's SSR adds this handler to elements with `onload`/`onerror` to replay early events. */
export const SVELTE_EVENT_REPLAY = 'this.__e=event';

/** Hosts whose players the cards embed (see the `<iframe>`s in src/lib/cards and Kit's embeds). */
export const FRAME_HOSTS: `https://${string}.${string}`[] = [
	'https://www.youtube.com', // YouTube card, Plyr's YouTube provider
	'https://www.youtube-nocookie.com', // YouTube links in posts (Kit)
	'https://open.spotify.com',
	'https://embed.music.apple.com',
	'https://bandcamp.com',
	'https://w.soundcloud.com',
	'https://plyr.fm',
	'https://stream.place',
	'https://*.webtil.es', // DASL loading server and isolated per-tile frames
	'https://www.kickstarter.com',
	'https://baserow.io',
	'https://www.baserow.io'
];

/** Third-party scripts: analytics in app.html, the YouTube iframe API that Plyr loads. */
const SCRIPT_HOSTS: `https://${string}.${string}`[] = [
	'https://umami-wispy-dream-8048.fly.dev',
	'https://www.youtube.com'
];

export const CSP_REPORT_PATH = '/api/csp-report';

/**
 * `inlineHashes`: `sha256-…` sources for the scripts above (computed in vite.config.ts), the last
 * one for SVELTE_EVENT_REPLAY; `unsafe-hashes` lets that one hash match an event handler attribute.
 * Kit's own inline scripts (event pages' palette) have constant bodies too: `kitInlineScriptHashes`.
 */
export function reportOnlyDirectives(inlineHashes: `sha256-${string}`[]): CspDirectives {
	return {
		'script-src': [
			'self',
			'unsafe-hashes',
			...inlineHashes,
			...(kitInlineScriptHashes as `sha256-${string}`[]),
			...SCRIPT_HOSTS
		],
		'worker-src': ['self', 'blob:'],
		'frame-src': ['self', ...FRAME_HOSTS],
		'object-src': ['none'],
		'base-uri': ['self'],
		'report-uri': [CSP_REPORT_PATH]
	};
}

const CSP_HEADERS = ['content-security-policy', 'content-security-policy-report-only'];

/**
 * Adds `'sha256-…'` sources for inline `<style>` elements a page rendered itself (a site theme, see
 * hooks.server.ts) to every style directive of the response's policies. The policy has no style
 * directive yet, so this changes nothing today; once one is added, the theme stays allowed.
 */
export function withStyleHashes(response: Response, hashes: readonly string[]): Response {
	if (!hashes.length) return response;
	const sources = [...new Set(hashes)].map((hash) => `'${hash}'`);
	let changed: Headers | undefined;
	for (const name of CSP_HEADERS) {
		const policy = response.headers.get(name);
		if (!policy) continue;
		const updated = policy
			.split(';')
			.map((directive) => {
				const [key] = directive.trim().split(/\s+/);
				if (key !== 'style-src' && key !== 'style-src-elem') return directive;
				const present = directive.trim().split(/\s+/);
				const lead = /^\s*/.exec(directive)![0];
				return (
					lead + [...present, ...sources.filter((source) => !present.includes(source))].join(' ')
				);
			})
			.join(';');
		if (updated === policy) continue;
		changed ??= new Headers(response.headers);
		changed.set(name, updated);
	}
	if (!changed) return response;
	return new Response(response.body, {
		status: response.status,
		statusText: response.statusText,
		headers: changed
	});
}

// ---------------------------------------------------------------------------------------------
// A stored page's policy (planning/page-cache.md §7.6). The policy has no nonce: it is the
// configured directives plus the hashes of the page's own inline scripts (Kit's hydration script)
// and theme style. Those hashes are kept with a stored page and the header is rebuilt from them.

/** The header Kit sets (report-only for now). */
export const CSP_HEADER = 'content-security-policy-report-only';

/** The hashes a policy has for one page, beyond the configured ones. */
export interface PageCsp {
	scripts: string[];
	styles: string[];
}

/** Kit writes directives in the order of its config schema (`@sveltejs/kit` core/config/options). */
const KIT_ORDER = [
	'child-src',
	'default-src',
	'frame-src',
	'worker-src',
	'connect-src',
	'font-src',
	'img-src',
	'manifest-src',
	'media-src',
	'object-src',
	'prefetch-src',
	'script-src',
	'script-src-elem',
	'script-src-attr',
	'style-src',
	'style-src-elem',
	'style-src-attr',
	'base-uri',
	'sandbox',
	'form-action',
	'frame-ancestors',
	'navigate-to',
	'report-uri',
	'report-to',
	'require-trusted-types-for',
	'trusted-types',
	'upgrade-insecure-requests',
	'require-sri-for',
	'block-all-mixed-content',
	'plugin-types',
	'referrer'
];

/** Kit's quoting of keyword and hash sources. */
const QUOTED = new Set([
	'self',
	'unsafe-eval',
	'unsafe-hashes',
	'unsafe-inline',
	'none',
	'strict-dynamic',
	'report-sample',
	'report-sha256',
	'report-sha384',
	'report-sha512',
	'wasm-unsafe-eval',
	'script'
]);
const quote = (source: string) =>
	QUOTED.has(source) || /^(nonce|sha\d\d\d)-/.test(source) ? `'${source}'` : source;

async function sha256(text: string): Promise<`sha256-${string}`> {
	const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
	return `sha256-${btoa(String.fromCharCode(...new Uint8Array(digest)))}`;
}

let configured: Promise<CspDirectives> | undefined;
/** The configured directives, as vite.config.ts passes them to Kit. */
function configuredDirectives(): Promise<CspDirectives> {
	return (configured ??= Promise.all(
		[THEME_SCRIPT, MODE_SCRIPT, SYSTEM_MODE_SCRIPT, EARLY_CLICK_SCRIPT, SVELTE_EVENT_REPLAY].map(
			sha256
		)
	).then(reportOnlyDirectives));
}

function parse(header: string): Map<string, string[]> {
	const out = new Map<string, string[]>();
	for (const part of header.split(';')) {
		const [name, ...sources] = part.trim().split(/\s+/);
		if (name) out.set(name, sources);
	}
	return out;
}

const hashes = (sources: string[] | undefined) =>
	(sources ?? []).filter((s) => /^'sha\d\d\d-/.test(s)).map((s) => s.slice(1, -1));

/** The page's own hashes in a policy header: what to keep with a stored page. */
export async function pageCsp(header: string): Promise<PageCsp> {
	const configuredScripts = new Set<string>((await configuredDirectives())['script-src'] ?? []);
	const directives = parse(header);
	const styles = new Set([
		...hashes(directives.get('style-src')),
		...hashes(directives.get('style-src-elem'))
	]);
	return {
		scripts: hashes(directives.get('script-src')).filter((h) => !configuredScripts.has(h)),
		styles: [...styles]
	};
}

/**
 * The policy header for a page from its hashes: the same string Kit and `withStyleHashes` give
 * the page when it is rendered (tested against a live page).
 */
export async function policyFor(page: PageCsp): Promise<string> {
	const directives = { ...(await configuredDirectives()) } as Record<string, unknown>;
	if (page.scripts.length) {
		directives['script-src'] = [
			...((directives['script-src'] as string[] | undefined) ??
				(directives['default-src'] as string[] | undefined) ??
				[]),
			...page.scripts
		];
	}
	for (const key of ['style-src', 'style-src-elem']) {
		const sources = directives[key] as string[] | undefined;
		if (sources) directives[key] = [...sources, ...page.styles.filter((h) => !sources.includes(h))];
	}
	const header: string[] = [];
	for (const key of KIT_ORDER) {
		const value = directives[key];
		if (!value) continue;
		header.push([key, ...(Array.isArray(value) ? value.map(quote) : [])].join(' '));
	}
	return header.join('; ');
}
