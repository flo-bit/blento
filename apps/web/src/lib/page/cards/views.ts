/**
 * The card views moved off the legacy `Item` (step 4c), by the legacy card type a node reads as
 * (`readCard(...).cardType`): every kind of that card type draws with it, as before.
 *
 * Imported eagerly here for server rendering (the page is rendered whole); the `CardType.view` of
 * each type loads the same component lazily.
 */
import type { Component } from 'svelte';
import type { CardViewProps } from '@atmo-dev/kit/page';
import type { CardData } from '../context.ts';
import BigSocialView from './bigsocial/BigSocialView.svelte';
import ButtonView from './button/ButtonView.svelte';
import ImageView from './image/ImageView.svelte';
import LinkView from './link/LinkView.svelte';
import SectionView from './section/SectionView.svelte';
import TextView from './text/TextView.svelte';
import YoutubeView from './youtube/YoutubeView.svelte';
import GifView from './gif/GifView.svelte';
import FluidTextView from './fluid-text/FluidTextView.svelte';
import LatestPostView from './latest-post/LatestPostView.svelte';
import BlueskyFeedView from './bluesky-feed/BlueskyFeedView.svelte';
import GitHubProfileView from './github-profile/GitHubProfileView.svelte';
import PublicationListView from './publication-list/PublicationListView.svelte';

export type StagedView = Component<CardViewProps<CardData>>;

export const VIEWS: Readonly<Record<string, StagedView>> = {
	link: LinkView,
	image: ImageView,
	text: TextView,
	section: SectionView,
	bigsocial: BigSocialView,
	button: ButtonView,
	youtubeVideo: YoutubeView,
	gif: GifView,
	'fluid-text': FluidTextView,
	latestPost: LatestPostView,
	blueskyFeed: BlueskyFeedView,
	githubProfile: GitHubProfileView,
	publicationList: PublicationListView
};

/**
 * Where a staged type's loaded data sits in the page's card data (`PageViewHost.loaded`): the key
 * under its legacy card type, or the whole entry. Types that load nothing are not listed.
 */
export const LOADED_KEYS: Readonly<
	Record<string, (settings: Record<string, any>, did: string) => string | undefined>
> = {
	latestPost: () => undefined,
	publicationList: () => undefined,
	githubProfile: (settings) => String(settings.user),
	blueskyFeed: (settings, did) => settings.did || settings.handle || did
};

/** Lazy views for the registry's `CardType.view`, by legacy card type. */
export const LAZY_VIEWS: Readonly<Record<string, () => Promise<{ default: StagedView }>>> = {
	link: () => import('./link/LinkView.svelte'),
	image: () => import('./image/ImageView.svelte'),
	text: () => import('./text/TextView.svelte'),
	section: () => import('./section/SectionView.svelte'),
	bigsocial: () => import('./bigsocial/BigSocialView.svelte'),
	button: () => import('./button/ButtonView.svelte'),
	youtubeVideo: () => import('./youtube/YoutubeView.svelte'),
	gif: () => import('./gif/GifView.svelte'),
	'fluid-text': () => import('./fluid-text/FluidTextView.svelte'),
	latestPost: () => import('./latest-post/LatestPostView.svelte'),
	blueskyFeed: () => import('./bluesky-feed/BlueskyFeedView.svelte'),
	githubProfile: () => import('./github-profile/GitHubProfileView.svelte'),
	publicationList: () => import('./publication-list/PublicationListView.svelte')
};
