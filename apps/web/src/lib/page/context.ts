/**
 * What card views need from the app that shows them (spec §2), passed through Svelte context so
 * `lib/page` imports nothing of the app. Every hook is optional except the site's DID; a view
 * without a hook leaves the feature out (no QR long-press, no full-screen image, no sign-in).
 */
import { getContext, setContext } from 'svelte';
import type { BlobRef } from '@atmo-dev/kit/page';

/** A Svelte action on a link: long-press shows its QR code (Blento's `qrOverlay`). */
export type QrAction = (
	node: HTMLElement,
	params?: { href?: string; context?: { title?: string; icon?: string; iconColor?: string } }
) => { update?(params: unknown): void; destroy?(): void } | void;

export interface PageViewHost {
	/** The site owner: blobs in its records are its blobs. */
	did: string;
	/** URL of a blob of `did` (the kit's `ImageHooks.blobUrl`). */
	blobUrl(did: string, blob: BlobRef): string | undefined;
	qr?: QrAction;
	/** Show an image full screen. */
	openImage?(src: string): void;
	/** A `#login` button: sign in, or go to the editor when signed in. */
	login?(): void;
}

/** The context key; tests pass `new Map([[PAGE_HOST, host]])` to `render`. */
export const PAGE_HOST = Symbol('page host');
export const getPageHost = (): PageViewHost => getContext(PAGE_HOST);
export const setPageHost = (host: PageViewHost): PageViewHost => setContext(PAGE_HOST, host);

/** No-op action for hosts without QR codes. */
export const noAction: QrAction = () => {};

/**
 * What a staged card view gets as `data` (step 4c): the type's settings as the page read them,
 * and the card's colour role. Until `PageData` carries nodes (step 5a), the page data stays
 * byte-identical, so views read these instead of `node` (a stub with the id).
 */
export interface CardData {
	settings: Record<string, any>;
	color?: string;
}
