import type { Component } from 'svelte';
import type { Item } from '#lib/types.ts';
import type { CacheService } from '#lib/helpers/cache.ts';
import type { Did } from '@atcute/lexicons';
import type { D1Database } from '@cloudflare/workers-types';

export type CreationModalComponentProps = {
	item: Item;
	oncreate: () => void;
	oncancel: () => void;
};

export type SettingsComponentProps = {
	item: Item;
	onclose: () => void;
};

export type ContentComponentProps = {
	item: Item;
	isEditing?: boolean;
};

export type CardDefinition = {
	type: string; // should be unique
	contentComponent: Component<ContentComponentProps>; // content of card
	editingContentComponent?: Component<ContentComponentProps>; // optional content of card in editing mode

	createNew?: (item: Item) => void; // set some custom cardData stuff here (or custom default sizes)

	creationModalComponent?: Component<CreationModalComponentProps>;

	upload?: (item: Item) => Promise<Item>; // optionally upload some other data needed for this card

	// if this component exists, a settings button with a popover will be shown containing this component
	settingsComponent?: Component<SettingsComponentProps>;

	// optionally load some extra data
	loadData?: (
		// all cards of that type
		items: Item[],
		{
			did,
			handle,
			cache,
			db
		}: {
			did: Did;
			handle: string;
			cache?: CacheService;
			/** The index, on the server. */
			db?: D1Database;
		}
	) => Promise<unknown>;

	// Opt into server-side KV caching of `loadData` results, with stale-while-revalidate.
	// Key = `${type}:${did}:${hash(items.cardData)}`. On SSR, a stale hit is returned
	// immediately while a background refresh repopulates the cache.
	cacheLoadData?: boolean | { ttl?: number; staleWindow?: number };

	// server-side version of loadData that calls external APIs directly
	// instead of going through self-referential /api/ routes (avoids 522 on Cloudflare Workers)
	loadDataServer?: (
		items: Item[],
		{
			did,
			handle,
			cache,
			platform
		}: {
			did: Did;
			handle: string;
			cache?: CacheService;
			platform?: App.Platform;
		}
	) => Promise<unknown>;

	// show color selection popup
	allowSetColor?: boolean;

	// default card background color one of 'base', 'accent', 'transparent', or one of the tailwind colors
	// (actual colors only, without 'gray', 'neutral', 'stone', etc)
	defaultColor?: string;

	// for resizing:
	minW?: number;
	maxW?: number;

	minH?: number;
	maxH?: number;

	canResize?: boolean;

	// allow rotation for this card type (default true — section can also disable)
	allowRotate?: boolean;

	// if true, content can render outside the card's bounds (no overflow:hidden on the inner wrapper)
	noOverflow?: boolean;

	canAdd?: (context: { collections: string[] }) => boolean;

	onUrlHandler?: (url: string, item: Item) => Item | null;
	urlHandlerPriority?: number;

	canChange?: (item: Item) => boolean;
	change?: (item: Item) => Item;

	// Config for the shared `SourceSettings` sidebar panel (edit the card's source URL).
	// Set `settingsComponent: SourceSettings` on the card to use it.
	source?: {
		label?: string;
		placeholder?: string;
		errorMessage?: string;
		// Current URL to pre-fill (default: item.cardData.href).
		currentUrl?: (item: Item) => string;
		// Apply a new URL; return false if invalid. Default: wraps `onUrlHandler`.
		apply?: (url: string, item: Item) => boolean;
	};

	name?: string;

	canHaveLabel?: boolean;

	migrate?: (item: Item) => void;

	groups?: string[];

	keywords?: string[];

	icon?: string;
};
