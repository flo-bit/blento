/**
 * What card views need from the app that shows them (spec §2), passed through Svelte context so
 * `lib/page` imports nothing of the app. Every hook is optional except the site's DID; a view
 * without a hook leaves the feature out (no QR long-press, no full-screen image, no sign-in).
 */
import { getContext, setContext } from 'svelte';
import type { Component } from 'svelte';
import type { BlobRef, SourceReader } from '@atmo-dev/kit/page';

/** A Svelte action on a link: long-press shows its QR code (Blento's `qrOverlay`). */
export type QrAction = (
	node: HTMLElement,
	params?: { href?: string; context?: { title?: string; icon?: string; iconColor?: string } }
) => { update?(params: unknown): void; destroy?(): void } | void;

export interface PageViewHost {
	/** The site owner: blobs in its records are its blobs. */
	did: string;
	/** The owner's handle, for links to apps that address accounts by handle. */
	handle?: string;
	/** URL of a blob of `did` (the kit's `ImageHooks.blobUrl`). `jpeg`: a JPEG rendition. */
	blobUrl(did: string, blob: BlobRef, opts?: { format?: 'jpeg' }): string | undefined;
	/** Resolve a pinned public sticker only while the creator's current record still matches. */
	stickerUrl?(
		ref: import('./sticker-pin.ts').Pin
	): Promise<import('./sticker-pin.ts').PinArt | undefined>;
	qr?: QrAction;
	/** Show an image full screen. */
	openImage?(src: string): void;
	/** Whether the signed-in account owns the site (owner-only controls). Read in the browser. */
	isOwner?(): boolean;
	/** A `#login` button: sign in, or go to the editor when signed in. */
	login?(): void;
	/** Whether the page is open in its editor, for its owner (Blento's `getCanEdit`): edit hints. */
	canEdit?(): boolean;
	/**
	 * What the page loaded for a card (step 4c, until `PageData` carries it per node): Blento's
	 * `additionalData`, keyed by legacy card type and the key each type uses. Absent: nothing.
	 */
	loaded?(cardType: string, key?: string): unknown;
	/**
	 * Browser reads for `live` (spec §3.2): a reader without a recorder, with the host's allowed
	 * origins. Absent (or `features.live: false`): views show what the page loaded.
	 */
	liveSources?(): SourceReader;
	/** Explicit visitor action only. */
	tangled?(
		url: string,
		mode: 'repos' | 'activity',
		signal: AbortSignal
	): Promise<import('./cards/tangled/adapter.ts').TangledData | null>;
	/** The checked metadata of the app that wrote a for-my activity (its `createdWith.clientId`). */
	forMyClient?(
		clientId: string,
		signal: AbortSignal
	): Promise<import('./cards/for-my/client.ts').ForMyClient | undefined>;
	/** The next page of an account's posts after `cursor` (a feed card scrolled to its end). */
	morePosts?(
		actor: string,
		cursor: string
	): Promise<{ feed?: unknown[]; cursor?: string } | undefined>;
	/** Play a YouTube video (by id) in the host's player. Absent: the card plays inline only. */
	playVideo?(id: string): void;
	/**
	 * The app's Bluesky post (Blento: `BlueskyPost`, with embeds and video), so post rendering
	 * stays one shared component. Absent: post cards show their link only.
	 */
	post?: Component<{
		feedViewPost?: unknown;
		showLogo?: boolean;
		showAvatar?: boolean;
		compact?: boolean;
	}>;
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
	/** What the type's `load` returned for this node, when it loads anything. */
	loaded?: unknown;
}
