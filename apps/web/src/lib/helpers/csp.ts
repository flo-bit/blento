// Content-Security-Policy, report-only for now. Imported by vite.config.ts (for SvelteKit's `csp`
// option) and by the components that inject the inline scripts below, so keep it dependency-free.
import type { sveltekit } from '@sveltejs/kit/vite';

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

/** mode-watcher's light/dark setup for `defaultMode="system"`, as a constant body. */
export const MODE_SCRIPT =
	'(function(){var e=document.documentElement,m=localStorage.getItem("mode-watcher-mode")||"system",' +
	'l=m==="light"||(m==="system"&&matchMedia("(prefers-color-scheme: light)").matches);' +
	'e.classList[l?"remove":"add"]("dark");e.style.colorScheme=l?"light":"dark";' +
	'localStorage.setItem("mode-watcher-mode",m)})()';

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
 */
export function reportOnlyDirectives(inlineHashes: `sha256-${string}`[]): CspDirectives {
	return {
		'script-src': ['self', 'unsafe-hashes', ...inlineHashes, ...SCRIPT_HOSTS],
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
