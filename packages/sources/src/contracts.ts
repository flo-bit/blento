/**
 * The methods and collections this package validates. A query against any other method still
 * runs, and its result is marked `validated: false`.
 */
import type * as v from '@atcute/lexicons/validations';
import {
	ComAtprotoRepoDescribeRepo,
	ComAtprotoRepoGetRecord,
	ComAtprotoRepoListRecords
} from '@atcute/atproto';
import {
	AppBskyActorGetProfile,
	AppBskyActorGetProfiles,
	AppBskyActorProfile,
	AppBskyFeedGetAuthorFeed,
	AppBskyFeedGetLikes,
	AppBskyFeedGetPosts,
	AppBskyFeedGetPostThread,
	AppBskyFeedPost
} from '@atcute/bluesky';
import { SiteStandardDocument, SiteStandardPublication } from '@atcute/standard-site';
import {
	CommunityLexiconCalendarEvent,
	CommunityLexiconCalendarRsvp,
	RsvpAtmoEventListAuthored,
	ToolsAtmoApiGetGithubContributors,
	ToolsAtmoApiGetGithubProfile,
	ToolsAtmoApiGetListenbrainzNowPlaying,
	ToolsAtmoApiGetListenbrainzRecentListens,
	ToolsAtmoApiGetRssFeed
} from './lexicons/index.js';

export const BSKY_APPVIEW = 'https://public.api.bsky.app';
export const TOOLS_ATMO = 'https://api.atmo.tools';
export const ATMO_RSVP = 'https://atmo.rsvp';

export const methods = {
	'app.bsky.actor.getProfile': AppBskyActorGetProfile.mainSchema,
	'app.bsky.actor.getProfiles': AppBskyActorGetProfiles.mainSchema,
	'app.bsky.feed.getAuthorFeed': AppBskyFeedGetAuthorFeed.mainSchema,
	'app.bsky.feed.getLikes': AppBskyFeedGetLikes.mainSchema,
	'app.bsky.feed.getPosts': AppBskyFeedGetPosts.mainSchema,
	'app.bsky.feed.getPostThread': AppBskyFeedGetPostThread.mainSchema,
	'com.atproto.repo.describeRepo': ComAtprotoRepoDescribeRepo.mainSchema,
	'com.atproto.repo.getRecord': ComAtprotoRepoGetRecord.mainSchema,
	'com.atproto.repo.listRecords': ComAtprotoRepoListRecords.mainSchema,
	'rsvp.atmo.event.listAuthored': RsvpAtmoEventListAuthored.mainSchema,
	'tools.atmo.api.getGithubContributors': ToolsAtmoApiGetGithubContributors.mainSchema,
	'tools.atmo.api.getGithubProfile': ToolsAtmoApiGetGithubProfile.mainSchema,
	'tools.atmo.api.getListenbrainzNowPlaying': ToolsAtmoApiGetListenbrainzNowPlaying.mainSchema,
	'tools.atmo.api.getListenbrainzRecentListens':
		ToolsAtmoApiGetListenbrainzRecentListens.mainSchema,
	'tools.atmo.api.getRssFeed': ToolsAtmoApiGetRssFeed.mainSchema
} as const;

export type KnownMethod = keyof typeof methods;
export type Output<M extends KnownMethod> = v.InferOutput<(typeof methods)[M]['output']['schema']>;
export type Params<M extends KnownMethod> = v.InferInput<(typeof methods)[M]['params']>;

export const collections = {
	'app.bsky.actor.profile': AppBskyActorProfile.mainSchema,
	'app.bsky.feed.post': AppBskyFeedPost.mainSchema,
	'community.lexicon.calendar.event': CommunityLexiconCalendarEvent.mainSchema,
	'community.lexicon.calendar.rsvp': CommunityLexiconCalendarRsvp.mainSchema,
	'site.standard.document': SiteStandardDocument.mainSchema,
	'site.standard.publication': SiteStandardPublication.mainSchema
} as const;

export type KnownCollection = keyof typeof collections;
export type RecordValue<C extends KnownCollection> = v.InferOutput<(typeof collections)[C]>;

export const isKnownMethod = (method: string): method is KnownMethod =>
	Object.hasOwn(methods, method);
export const isKnownCollection = (collection: string): collection is KnownCollection =>
	Object.hasOwn(collections, collection);
