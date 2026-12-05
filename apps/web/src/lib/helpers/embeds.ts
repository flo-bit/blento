import { safeHttpUrl } from '@atmo-dev/kit/urls';

/**
 * Validates an iframe `src` taken from record data. Only HTTPS URLs on one of `hosts`,
 * optionally under `pathPrefix`, are returned; anything else yields `undefined` so the
 * card renders its fallback instead of the frame.
 */
export function safeEmbedSrc(
	value: unknown,
	{ hosts, pathPrefix }: { hosts: string[]; pathPrefix?: string | RegExp }
): string | undefined {
	const href = safeHttpUrl(value);
	if (!href) return undefined;
	const url = new URL(href);
	if (url.protocol !== 'https:' || !hosts.includes(url.hostname)) return undefined;
	if (typeof pathPrefix === 'string' && !url.pathname.startsWith(pathPrefix)) return undefined;
	if (pathPrefix instanceof RegExp && !pathPrefix.test(url.pathname)) return undefined;
	return href;
}
