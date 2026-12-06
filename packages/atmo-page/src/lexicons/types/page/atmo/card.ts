import type {} from '@atcute/lexicons';
import * as v from '@atcute/lexicons/validations';
import * as PageAtmoDefs from './defs.js';

const _clockSchema = /*#__PURE__*/ v.object({
	$type: /*#__PURE__*/ v.optional(/*#__PURE__*/ v.literal('page.atmo.card#clock')),
	/**
	 * IANA time zone name, for example `Europe/Berlin`. Absent or unknown: the visitor's own.
	 * @maxLength 64
	 */
	timezone: /*#__PURE__*/ v.optional(
		/*#__PURE__*/ v.constrain(/*#__PURE__*/ v.string(), [/*#__PURE__*/ v.stringLength(0, 64)])
	)
});
const _collectionsSchema = /*#__PURE__*/ v.object({
	$type: /*#__PURE__*/ v.optional(/*#__PURE__*/ v.literal('page.atmo.card#collections'))
});
const _countdownSchema = /*#__PURE__*/ v.object({
	$type: /*#__PURE__*/ v.optional(/*#__PURE__*/ v.literal('page.atmo.card#countdown')),
	/**
	 * Absent: nothing to count down to; renderers show the fallback.
	 */
	target: /*#__PURE__*/ v.optional(/*#__PURE__*/ v.datetimeString())
});
const _videoSchema = /*#__PURE__*/ v.object({
	$type: /*#__PURE__*/ v.optional(/*#__PURE__*/ v.literal('page.atmo.card#video')),
	/**
	 * @maxLength 10000
	 * @maxGraphemes 1000
	 */
	alt: /*#__PURE__*/ v.optional(
		/*#__PURE__*/ v.constrain(/*#__PURE__*/ v.string(), [
			/*#__PURE__*/ v.stringLength(0, 10000),
			/*#__PURE__*/ v.stringGraphemes(0, 1000)
		])
	),
	get aspectRatio() {
		return /*#__PURE__*/ v.optional(PageAtmoDefs.aspectRatioSchema);
	},
	/**
	 * @accept video/*
	 * @maxSize 100000000
	 */
	video: /*#__PURE__*/ v.constrain(/*#__PURE__*/ v.blob(), [
		/*#__PURE__*/ v.blobSize(100000000),
		/*#__PURE__*/ v.blobAccept(['video/*'])
	])
});
type clock$schematype = typeof _clockSchema;
type collections$schematype = typeof _collectionsSchema;
type countdown$schematype = typeof _countdownSchema;
type video$schematype = typeof _videoSchema;

export interface clockSchema extends clock$schematype {}

export interface collectionsSchema extends collections$schematype {}

export interface countdownSchema extends countdown$schematype {}

export interface videoSchema extends video$schematype {}
export const clockSchema = _clockSchema as clockSchema;
export const collectionsSchema = _collectionsSchema as collectionsSchema;
export const countdownSchema = _countdownSchema as countdownSchema;
export const videoSchema = _videoSchema as videoSchema;

export interface Clock extends v.InferInput<typeof clockSchema> {}

export interface Collections extends v.InferInput<typeof collectionsSchema> {}

export interface Countdown extends v.InferInput<typeof countdownSchema> {}

export interface Video extends v.InferInput<typeof videoSchema> {}
