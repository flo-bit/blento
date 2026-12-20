/**
 * The card views moved off the legacy `Item` (step 4c), by the legacy card type a node reads as
 * (`readCard(...).cardType`): every kind of that card type draws with it, as before.
 *
 * Imported eagerly here for server rendering (the page is rendered whole); the `CardType.view` of
 * each type loads the same component lazily.
 */
import type { Component } from 'svelte';
import type { CardViewProps } from '@atmo-dev/kit/page';
import type { CardSection } from '../sections.ts';
import type { CardData } from '../context.ts';
import { normalizeFeedUrl } from './rss/util.ts';
import GrainView from './grain/GrainView.svelte';
import BigSocialView from './bigsocial/BigSocialView.svelte';
import ButtonView from './button/ButtonView.svelte';
import ImageView from './image/ImageView.svelte';
import MapView from './atlas/MapView.svelte';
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
import SpotifyView from './spotify/SpotifyView.svelte';
import AppleMusicView from './apple-music/AppleMusicView.svelte';
import BandcampView from './bandcamp/BandcampView.svelte';
import SoundCloudView from './soundcloud/SoundCloudView.svelte';
import PlyrView from './plyr/PlyrView.svelte';
import LivestreamView from './livestream/LivestreamView.svelte';
import ClockView from './clock/ClockView.svelte';
import CountdownView from './countdown/CountdownView.svelte';
import BlueskyMediaView from './bluesky-media/BlueskyMediaView.svelte';
import VideoView from './video/VideoView.svelte';
import CollectionsView from './collections/CollectionsView.svelte';
import BlueskyPostView from './bluesky-post/BlueskyPostView.svelte';
import PinnedPostView from './pinned-post/PinnedPostView.svelte';
import TealView from './teal/TealView.svelte';
import RockskyView from './rocksky/RockskyView.svelte';
import NpmxView from './npmx/NpmxView.svelte';
import PopfeedView from './popfeed/PopfeedView.svelte';
import BufoView from './bufo/BufoView.svelte';
import RpgView from './rpg/RpgView.svelte';
import AtmochiView from './atmochi/AtmochiView.svelte';
import ForMyActivityView from './for-my/ForMyActivityView.svelte';
import ForMyWeekView from './for-my/ForMyWeekView.svelte';
import EventView from './event/EventView.svelte';
import UpcomingEventsView from './upcoming-events/UpcomingEventsView.svelte';
import GuestbookView from './guestbook/GuestbookView.svelte';
import LatestLivestreamView from './livestream/LatestLivestreamView.svelte';
import GitHubContributorsView from './github-contributors/GitHubContributorsView.svelte';
import RecentListensView from './listenbrainz/RecentListensView.svelte';
import RssFeedView from './rss/RssFeedView.svelte';
import NowPlayingView from './listenbrainz/NowPlayingView.svelte';
import VCardView from './vcard/VCardView.svelte';

export type ViewProps<Data = CardData> = CardViewProps<Data> & { section?: CardSection };
export type StagedView = Component<ViewProps>;

export const VIEWS: Readonly<Record<string, StagedView>> = {
	'grain-gallery': GrainView,
	link: LinkView,
	image: ImageView,
	mapLocation: MapView,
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
	publicationList: PublicationListView,
	'spotify-list-embed': SpotifyView,
	'apple-music-embed': AppleMusicView,
	'bandcamp-embed': BandcampView,
	'soundcloud-embed': SoundCloudView,
	'plyr-fm': PlyrView,
	livestreamEmbed: LivestreamView,
	'plyr-fm-collection': PlyrView,
	clock: ClockView,
	countdown: CountdownView,
	blueskyMedia: BlueskyMediaView,
	video: VideoView,
	atprotocollections: CollectionsView,
	blueskyPost: BlueskyPostView,
	pinnedPost: PinnedPostView,
	recentTealFMPlays: TealView,
	recentRockskyPlays: RockskyView,
	npmxLikes: NpmxView,
	recentPopfeedReviews: PopfeedView,
	bufoStatus: BufoView,
	rpgActor: RpgView,
	atmochiPet: AtmochiView,
	forMyActivity: ForMyActivityView,
	forMyWeek: ForMyWeekView,
	event: EventView,
	upcomingEvents: UpcomingEventsView,
	guestbook: GuestbookView,
	latestLivestream: LatestLivestreamView,
	githubContributors: GitHubContributorsView,
	listenbrainzRecentListens: RecentListensView,
	rssFeed: RssFeedView,
	listenbrainzNowPlaying: NowPlayingView,
	vcard: VCardView
};

/**
 * Where a staged type's loaded data sits in the page's card data (`PageViewHost.loaded`): the key
 * under its legacy card type, or the whole entry. Types that load nothing are not listed.
 */
export const LOADED_KEYS: Readonly<
	Record<string, (settings: Record<string, any>, did: string, id: string) => string | undefined>
> = {
	'grain-gallery': (settings) => String(settings.galleryUri),
	latestPost: () => undefined,
	publicationList: () => undefined,
	githubProfile: (settings) => String(settings.user),
	blueskyFeed: (settings, did) => settings.did || settings.handle || did,
	atprotocollections: () => undefined,
	blueskyPost: (settings) => String(settings.uri),
	pinnedPost: (settings, did) => settings.did || did,
	recentTealFMPlays: () => undefined,
	recentRockskyPlays: () => undefined,
	npmxLikes: () => undefined,
	recentPopfeedReviews: () => undefined,
	bufoStatus: () => undefined,
	rpgActor: () => undefined,
	atmochiPet: () => undefined,
	forMyActivity: (_settings, _did, id) => id,
	forMyWeek: () => undefined,
	event: (_settings, _did, id) => id,
	upcomingEvents: () => undefined,
	guestbook: (settings) => String(settings.uri),
	latestLivestream: () => undefined,
	githubContributors: (settings) =>
		`${settings.look === 'repository' ? 'repo:' : ''}${settings.owner}/${settings.repo}`,
	listenbrainzRecentListens: (settings) => `listenbrainzRecentListens:${settings.username}`,
	rssFeed: (settings) => normalizeFeedUrl(String(settings.href ?? ''))
};

/** Lazy views for the registry's `CardType.view`, by legacy card type. */
export const LAZY_VIEWS: Readonly<Record<string, () => Promise<{ default: StagedView }>>> = {
	'grain-gallery': () => import('./grain/GrainView.svelte'),
	link: () => import('./link/LinkView.svelte'),
	image: () => import('./image/ImageView.svelte'),
	mapLocation: () => import('./atlas/MapView.svelte'),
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
	publicationList: () => import('./publication-list/PublicationListView.svelte'),
	'spotify-list-embed': () => import('./spotify/SpotifyView.svelte'),
	'apple-music-embed': () => import('./apple-music/AppleMusicView.svelte'),
	'bandcamp-embed': () => import('./bandcamp/BandcampView.svelte'),
	'soundcloud-embed': () => import('./soundcloud/SoundCloudView.svelte'),
	'plyr-fm': () => import('./plyr/PlyrView.svelte'),
	livestreamEmbed: () => import('./livestream/LivestreamView.svelte'),
	'plyr-fm-collection': () => import('./plyr/PlyrView.svelte'),
	clock: () => import('./clock/ClockView.svelte'),
	countdown: () => import('./countdown/CountdownView.svelte'),
	blueskyMedia: () => import('./bluesky-media/BlueskyMediaView.svelte'),
	video: () => import('./video/VideoView.svelte'),
	atprotocollections: () => import('./collections/CollectionsView.svelte'),
	blueskyPost: () => import('./bluesky-post/BlueskyPostView.svelte'),
	pinnedPost: () => import('./pinned-post/PinnedPostView.svelte'),
	recentTealFMPlays: () => import('./teal/TealView.svelte'),
	recentRockskyPlays: () => import('./rocksky/RockskyView.svelte'),
	npmxLikes: () => import('./npmx/NpmxView.svelte'),
	recentPopfeedReviews: () => import('./popfeed/PopfeedView.svelte'),
	bufoStatus: () => import('./bufo/BufoView.svelte'),
	rpgActor: () => import('./rpg/RpgView.svelte'),
	atmochiPet: () => import('./atmochi/AtmochiView.svelte'),
	forMyActivity: () => import('./for-my/ForMyActivityView.svelte'),
	forMyWeek: () => import('./for-my/ForMyWeekView.svelte'),
	event: () => import('./event/EventView.svelte'),
	upcomingEvents: () => import('./upcoming-events/UpcomingEventsView.svelte'),
	guestbook: () => import('./guestbook/GuestbookView.svelte'),
	latestLivestream: () => import('./livestream/LatestLivestreamView.svelte'),
	githubContributors: () => import('./github-contributors/GitHubContributorsView.svelte'),
	listenbrainzRecentListens: () => import('./listenbrainz/RecentListensView.svelte'),
	rssFeed: () => import('./rss/RssFeedView.svelte'),
	listenbrainzNowPlaying: () => import('./listenbrainz/NowPlayingView.svelte'),
	vcard: () => import('./vcard/VCardView.svelte')
};
