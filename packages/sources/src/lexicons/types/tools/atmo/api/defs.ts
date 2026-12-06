import type {} from '@atcute/lexicons';
import * as v from '@atcute/lexicons/validations';

const _githubContributionDaySchema = /*#__PURE__*/ v.object({
	$type: /*#__PURE__*/ v.optional(
		/*#__PURE__*/ v.literal('tools.atmo.api.defs#githubContributionDay')
	),
	/**
	 * Contributions on this day.
	 * @minimum 0
	 */
	count: /*#__PURE__*/ v.integer(),
	/**
	 * The calendar day as YYYY-MM-DD, as GitHub shows it.
	 * @maxLength 10
	 */
	date: /*#__PURE__*/ v.constrain(/*#__PURE__*/ v.string(), [/*#__PURE__*/ v.stringLength(0, 10)]),
	/**
	 * GitHub's shading for the day: 0 none, 1–4 from few to most, relative to this user's year.
	 * @minimum 0
	 * @maximum 4
	 */
	level: /*#__PURE__*/ v.constrain(/*#__PURE__*/ v.integer(), [/*#__PURE__*/ v.integerRange(0, 4)])
});
const _githubContributionWeekSchema = /*#__PURE__*/ v.object({
	$type: /*#__PURE__*/ v.optional(
		/*#__PURE__*/ v.literal('tools.atmo.api.defs#githubContributionWeek')
	),
	/**
	 * Sunday first. The first and last week of the year can be shorter than seven days.
	 * @maxLength 7
	 */
	get days() {
		return /*#__PURE__*/ v.constrain(/*#__PURE__*/ v.array(githubContributionDaySchema), [
			/*#__PURE__*/ v.arrayLength(0, 7)
		]);
	}
});
const _githubContributorViewSchema = /*#__PURE__*/ v.object({
	$type: /*#__PURE__*/ v.optional(
		/*#__PURE__*/ v.literal('tools.atmo.api.defs#githubContributorView')
	),
	/**
	 * @maxLength 2048
	 */
	avatar: /*#__PURE__*/ v.optional(
		/*#__PURE__*/ v.constrain(/*#__PURE__*/ v.genericUriString(), [
			/*#__PURE__*/ v.stringLength(0, 2048)
		])
	),
	/**
	 * Commits to the default branch, as GitHub counts them.
	 * @minimum 0
	 */
	contributions: /*#__PURE__*/ v.integer(),
	/**
	 * @maxLength 39
	 */
	login: /*#__PURE__*/ v.constrain(/*#__PURE__*/ v.string(), [/*#__PURE__*/ v.stringLength(0, 39)]),
	/**
	 * The contributor's GitHub profile.
	 * @maxLength 2048
	 */
	url: /*#__PURE__*/ v.constrain(/*#__PURE__*/ v.genericUriString(), [
		/*#__PURE__*/ v.stringLength(0, 2048)
	])
});
const _listenbrainzListenViewSchema = /*#__PURE__*/ v.object({
	$type: /*#__PURE__*/ v.optional(
		/*#__PURE__*/ v.literal('tools.atmo.api.defs#listenbrainzListenView')
	),
	/**
	 * @maxLength 3000
	 * @maxGraphemes 300
	 */
	artist: /*#__PURE__*/ v.constrain(/*#__PURE__*/ v.string(), [
		/*#__PURE__*/ v.stringLength(0, 3000),
		/*#__PURE__*/ v.stringGraphemes(0, 300)
	]),
	/**
	 * A 250 px cover from the Cover Art Archive. Set when the listen names a release; it can still be missing there (the address then answers 404) unless ListenBrainz knew of a cover.
	 * @maxLength 2048
	 */
	coverArt: /*#__PURE__*/ v.optional(
		/*#__PURE__*/ v.constrain(/*#__PURE__*/ v.genericUriString(), [
			/*#__PURE__*/ v.stringLength(0, 2048)
		])
	),
	/**
	 * Absent on the track playing now.
	 */
	playedAt: /*#__PURE__*/ v.optional(/*#__PURE__*/ v.datetimeString()),
	/**
	 * MusicBrainz recording id, when ListenBrainz matched the listen.
	 * @maxLength 36
	 */
	recordingMbid: /*#__PURE__*/ v.optional(
		/*#__PURE__*/ v.constrain(/*#__PURE__*/ v.string(), [/*#__PURE__*/ v.stringLength(0, 36)])
	),
	/**
	 * The album or single.
	 * @maxLength 3000
	 * @maxGraphemes 300
	 */
	release: /*#__PURE__*/ v.optional(
		/*#__PURE__*/ v.constrain(/*#__PURE__*/ v.string(), [
			/*#__PURE__*/ v.stringLength(0, 3000),
			/*#__PURE__*/ v.stringGraphemes(0, 300)
		])
	),
	/**
	 * MusicBrainz release id.
	 * @maxLength 36
	 */
	releaseMbid: /*#__PURE__*/ v.optional(
		/*#__PURE__*/ v.constrain(/*#__PURE__*/ v.string(), [/*#__PURE__*/ v.stringLength(0, 36)])
	),
	/**
	 * @maxLength 3000
	 * @maxGraphemes 300
	 */
	track: /*#__PURE__*/ v.constrain(/*#__PURE__*/ v.string(), [
		/*#__PURE__*/ v.stringLength(0, 3000),
		/*#__PURE__*/ v.stringGraphemes(0, 300)
	])
});
type githubContributionDay$schematype = typeof _githubContributionDaySchema;
type githubContributionWeek$schematype = typeof _githubContributionWeekSchema;
type githubContributorView$schematype = typeof _githubContributorViewSchema;
type listenbrainzListenView$schematype = typeof _listenbrainzListenViewSchema;

export interface githubContributionDaySchema extends githubContributionDay$schematype {}

export interface githubContributionWeekSchema extends githubContributionWeek$schematype {}

export interface githubContributorViewSchema extends githubContributorView$schematype {}

export interface listenbrainzListenViewSchema extends listenbrainzListenView$schematype {}
export const githubContributionDaySchema =
	_githubContributionDaySchema as githubContributionDaySchema;
export const githubContributionWeekSchema =
	_githubContributionWeekSchema as githubContributionWeekSchema;
export const githubContributorViewSchema =
	_githubContributorViewSchema as githubContributorViewSchema;
export const listenbrainzListenViewSchema =
	_listenbrainzListenViewSchema as listenbrainzListenViewSchema;

export interface GithubContributionDay extends v.InferInput<typeof githubContributionDaySchema> {}

export interface GithubContributionWeek extends v.InferInput<typeof githubContributionWeekSchema> {}

export interface GithubContributorView extends v.InferInput<typeof githubContributorViewSchema> {}

export interface ListenbrainzListenView extends v.InferInput<typeof listenbrainzListenViewSchema> {}
