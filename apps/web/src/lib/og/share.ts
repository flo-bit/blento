/**
 * One page's share card, and its version: the page head links the card by version, the image
 * route builds the same card from current records and serves it. Same inputs, same version.
 */
import { PUBLIC_DOMAIN } from '$app/env/public';
import { pickLayout, type Choice, type ShareCard } from './card.ts';
import { blobRef, readShare, type ShareSource } from './read.ts';
import { shareTheme } from './theme.ts';

/** Bump with any change to layouts, fonts, theme mapping or what `readShare` takes. */
export const TEMPLATE = 'c5';

type Data = Record<string, unknown>;
const obj = (value: unknown): Data =>
	value && typeof value === 'object' && !Array.isArray(value) ? (value as Data) : {};

/** The site's stored choice: a layout name, absent for Auto. */
export const shareChoice = (site: unknown): unknown => obj(obj(site).theme).shareCard;

export function shareCard(
	source: ShareSource,
	choice: Choice | unknown = shareChoice(source.site)
): ShareCard {
	const content = readShare(source);
	const page = obj(source.page);
	return {
		layout: pickLayout(choice, content),
		content,
		theme: shareTheme(obj(source.site).theme, page.theme)
	};
}

export async function shareVersion(card: ShareCard): Promise<string> {
	const digest = await crypto.subtle.digest(
		'SHA-256',
		new TextEncoder().encode(JSON.stringify([TEMPLATE, card]))
	);
	return Array.from(new Uint8Array(digest).slice(0, 12), (b) =>
		b.toString(16).padStart(2, '0')
	).join('');
}

/** The card's address: by DID (stable across handle changes), path and version. */
export function shareUrl(origin: string, did: string, path: string, version: string): string {
	const url = new URL(`/${did}/og.jpg`, origin);
	if (path !== '/') url.searchParams.set('p', path);
	url.searchParams.set('v', version);
	return url.href;
}

/** A blob CID from one of the image CDN's addresses for `did` (`…/plain/<did>/<cid>@jpeg`). */
export function cdnCid(url: unknown, did: string): string | undefined {
	if (typeof url !== 'string') return;
	const match = /\/img\/[a-z_]+\/plain\/([^/]+)\/(b[a-z2-7]{20,100})@/.exec(url);
	return match && decodeURIComponent(match[1]) === did ? match[2] : undefined;
}

/**
 * The owner's Bluesky profile as the card uses it: from the record when the render read it,
 * else the CDN address of the avatar it was shown with.
 */
export function shareProfile(
	records: { uri: string; value: unknown }[],
	did: string,
	view?: { displayName?: string; description?: string; avatar?: string }
): ShareSource['profile'] {
	const record = obj(
		records.find((r) => r.uri === `at://${did}/app.bsky.actor.profile/self`)?.value
	);
	const avatarCid = cdnCid(view?.avatar, did);
	const avatar = blobRef(record.avatar) ?? (avatarCid ? { cid: avatarCid } : undefined);
	const banner = blobRef(record.banner);
	const text = (value: unknown) => (typeof value === 'string' && value ? value : undefined);
	const displayName = text(record.displayName) ?? text(view?.displayName);
	const description = text(record.description) ?? text(view?.description);
	return {
		...(displayName && { displayName }),
		...(description && { description }),
		...(avatar && { avatar }),
		...(banner && { banner })
	};
}

/** The head's image address for a page's card. */
export async function shareImageUrl(card: ShareCard, did: string, path: string): Promise<string> {
	return shareUrl(PUBLIC_DOMAIN || 'https://atmo.page', did, path, await shareVersion(card));
}
