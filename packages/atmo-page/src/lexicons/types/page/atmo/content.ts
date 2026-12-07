import type {} from '@atcute/lexicons';
import * as v from '@atcute/lexicons/validations';
import * as PageAtmoDefs from './defs.js';
import * as PageAtmoSource from './source.js';

const _embedSchema = /*#__PURE__*/ v.object({
	$type: /*#__PURE__*/ v.optional(/*#__PURE__*/ v.literal('page.atmo.content#embed')),
	get aspectRatio() {
		return /*#__PURE__*/ v.optional(PageAtmoDefs.aspectRatioSchema);
	},
	/**
	 * Hint only; the renderer checks the URL itself.
	 * @maxLength 64
	 */
	provider: /*#__PURE__*/ v.optional(
		/*#__PURE__*/ v.constrain(
			/*#__PURE__*/ v.string<
				| 'appleMusic'
				| 'bandcamp'
				| 'giphy'
				| 'plyrfm'
				| 'soundcloud'
				| 'spotify'
				| 'streamplace'
				| 'youtube'
				| (string & {})
			>(),
			[/*#__PURE__*/ v.stringLength(0, 64)]
		)
	),
	/**
	 * @maxLength 3000
	 * @maxGraphemes 300
	 */
	title: /*#__PURE__*/ v.optional(
		/*#__PURE__*/ v.constrain(/*#__PURE__*/ v.string(), [
			/*#__PURE__*/ v.stringLength(0, 3000),
			/*#__PURE__*/ v.stringGraphemes(0, 300)
		])
	),
	/**
	 * The provider's page URL (`https:`). Renderers frame only providers on their own allowlist; otherwise a link, under the safe link schemes of `page.atmo.defs#fallback`.
	 */
	uri: /*#__PURE__*/ v.genericUriString()
});
const _imageSchema = /*#__PURE__*/ v.object({
	$type: /*#__PURE__*/ v.optional(/*#__PURE__*/ v.literal('page.atmo.content#image')),
	/**
	 * An empty string marks a decorative image; absent means none was provided.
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
	 * @accept image/*
	 * @maxSize 10000000
	 */
	image: /*#__PURE__*/ v.constrain(/*#__PURE__*/ v.blob(), [
		/*#__PURE__*/ v.blobSize(10000000),
		/*#__PURE__*/ v.blobAccept(['image/*'])
	])
});
const _linkSchema = /*#__PURE__*/ v.object({
	$type: /*#__PURE__*/ v.optional(/*#__PURE__*/ v.literal('page.atmo.content#link')),
	/**
	 * @maxLength 30000
	 * @maxGraphemes 3000
	 */
	description: /*#__PURE__*/ v.optional(
		/*#__PURE__*/ v.constrain(/*#__PURE__*/ v.string(), [
			/*#__PURE__*/ v.stringLength(0, 30000),
			/*#__PURE__*/ v.stringGraphemes(0, 3000)
		])
	),
	get icon() {
		return /*#__PURE__*/ v.optional(PageAtmoDefs.imageSchema);
	},
	get image() {
		return /*#__PURE__*/ v.optional(PageAtmoDefs.imageSchema);
	},
	/**
	 * @maxLength 3000
	 * @maxGraphemes 300
	 */
	title: /*#__PURE__*/ v.optional(
		/*#__PURE__*/ v.constrain(/*#__PURE__*/ v.string(), [
			/*#__PURE__*/ v.stringLength(0, 3000),
			/*#__PURE__*/ v.stringGraphemes(0, 300)
		])
	),
	/**
	 * A `page.atmo.page` AT URI resolves to that page's path. Renderers navigate only to safe link schemes (`https:`, `http:`, `mailto:`, `tel:`, `data:text/vcard`; see `page.atmo.defs#fallback`).
	 */
	uri: /*#__PURE__*/ v.genericUriString()
});
const _locationSchema = /*#__PURE__*/ v.object({
	$type: /*#__PURE__*/ v.optional(/*#__PURE__*/ v.literal('page.atmo.content#location')),
	/**
	 * @maxLength 32
	 */
	latitude: /*#__PURE__*/ v.constrain(/*#__PURE__*/ v.string(), [
		/*#__PURE__*/ v.stringLength(0, 32)
	]),
	/**
	 * @maxLength 32
	 */
	longitude: /*#__PURE__*/ v.constrain(/*#__PURE__*/ v.string(), [
		/*#__PURE__*/ v.stringLength(0, 32)
	]),
	/**
	 * @maxLength 3000
	 * @maxGraphemes 300
	 */
	name: /*#__PURE__*/ v.optional(
		/*#__PURE__*/ v.constrain(/*#__PURE__*/ v.string(), [
			/*#__PURE__*/ v.stringLength(0, 3000),
			/*#__PURE__*/ v.stringGraphemes(0, 300)
		])
	),
	/**
	 * Link the map to a maps site or app. Renderers build that link from the coordinates themselves.
	 */
	openInMaps: /*#__PURE__*/ v.optional(/*#__PURE__*/ v.boolean()),
	/**
	 * @minimum 0
	 * @maximum 22
	 */
	zoom: /*#__PURE__*/ v.optional(
		/*#__PURE__*/ v.constrain(/*#__PURE__*/ v.integer(), [/*#__PURE__*/ v.integerRange(0, 22)])
	)
});
const _profileSchema = /*#__PURE__*/ v.object({
	$type: /*#__PURE__*/ v.optional(/*#__PURE__*/ v.literal('page.atmo.content#profile'))
});
const _recordRefSchema = /*#__PURE__*/ v.object({
	$type: /*#__PURE__*/ v.optional(/*#__PURE__*/ v.literal('page.atmo.content#recordRef')),
	/**
	 * The record is named by context instead of a stored URI: the page's route (item pages) or the newest record of a collection.
	 */
	get context() {
		return /*#__PURE__*/ v.optional(
			/*#__PURE__*/ v.variant([PageAtmoSource.latestRecordSchema, PageAtmoSource.routeRecordSchema])
		);
	},
	/**
	 * A full record AT URI. Cross-repository references are allowed.
	 */
	uri: /*#__PURE__*/ v.optional(/*#__PURE__*/ v.resourceUriString())
});
const _textSchema = /*#__PURE__*/ v.object({
	$type: /*#__PURE__*/ v.optional(/*#__PURE__*/ v.literal('page.atmo.content#text')),
	/**
	 * `markdown` is a CommonMark/GFM subset without raw HTML. Default, and for unknown values, `plain`.
	 * @maxLength 32
	 */
	format: /*#__PURE__*/ v.optional(
		/*#__PURE__*/ v.constrain(/*#__PURE__*/ v.string<'markdown' | 'plain' | (string & {})>(), [
			/*#__PURE__*/ v.stringLength(0, 32)
		])
	),
	/**
	 * @maxLength 3
	 */
	langs: /*#__PURE__*/ v.optional(
		/*#__PURE__*/ v.constrain(/*#__PURE__*/ v.array(/*#__PURE__*/ v.languageCodeString()), [
			/*#__PURE__*/ v.arrayLength(0, 3)
		])
	),
	/**
	 * @maxLength 300000
	 * @maxGraphemes 100000
	 */
	text: /*#__PURE__*/ v.constrain(/*#__PURE__*/ v.string(), [
		/*#__PURE__*/ v.stringLength(0, 300000),
		/*#__PURE__*/ v.stringGraphemes(0, 100000)
	])
});
const _tileSchema = /*#__PURE__*/ v.object({
	$type: /*#__PURE__*/ v.optional(/*#__PURE__*/ v.literal('page.atmo.content#tile')),
	/**
	 * Pins one version of the tile. Absent: the record's current version.
	 */
	cid: /*#__PURE__*/ v.optional(/*#__PURE__*/ v.cidString()),
	/**
	 * The tile's `ing.dasl.masl` record.
	 */
	uri: /*#__PURE__*/ v.resourceUriString()
});
const _viewSchema = /*#__PURE__*/ v.object({
	$type: /*#__PURE__*/ v.optional(/*#__PURE__*/ v.literal('page.atmo.content#view')),
	/**
	 * Rendering hint. Unknown or absent: the renderer's default.
	 * @maxLength 64
	 */
	hint: /*#__PURE__*/ v.optional(
		/*#__PURE__*/ v.constrain(/*#__PURE__*/ v.string<'card' | 'compact' | (string & {})>(), [
			/*#__PURE__*/ v.stringLength(0, 64)
		])
	),
	/**
	 * Name of one of this node's inputs.
	 * @maxLength 64
	 */
	input: /*#__PURE__*/ v.constrain(/*#__PURE__*/ v.string(), [/*#__PURE__*/ v.stringLength(0, 64)])
});
type embed$schematype = typeof _embedSchema;
type image$schematype = typeof _imageSchema;
type link$schematype = typeof _linkSchema;
type location$schematype = typeof _locationSchema;
type profile$schematype = typeof _profileSchema;
type recordRef$schematype = typeof _recordRefSchema;
type text$schematype = typeof _textSchema;
type tile$schematype = typeof _tileSchema;
type view$schematype = typeof _viewSchema;

export interface embedSchema extends embed$schematype {}

export interface imageSchema extends image$schematype {}

export interface linkSchema extends link$schematype {}

export interface locationSchema extends location$schematype {}

export interface profileSchema extends profile$schematype {}

export interface recordRefSchema extends recordRef$schematype {}

export interface textSchema extends text$schematype {}

export interface tileSchema extends tile$schematype {}

export interface viewSchema extends view$schematype {}
export const embedSchema = _embedSchema as embedSchema;
export const imageSchema = _imageSchema as imageSchema;
export const linkSchema = _linkSchema as linkSchema;
export const locationSchema = _locationSchema as locationSchema;
export const profileSchema = _profileSchema as profileSchema;
export const recordRefSchema = _recordRefSchema as recordRefSchema;
export const textSchema = _textSchema as textSchema;
export const tileSchema = _tileSchema as tileSchema;
export const viewSchema = _viewSchema as viewSchema;

export interface Embed extends v.InferInput<typeof embedSchema> {}

export interface Image extends v.InferInput<typeof imageSchema> {}

export interface Link extends v.InferInput<typeof linkSchema> {}

export interface Location extends v.InferInput<typeof locationSchema> {}

export interface Profile extends v.InferInput<typeof profileSchema> {}

export interface RecordRef extends v.InferInput<typeof recordRefSchema> {}

export interface Text extends v.InferInput<typeof textSchema> {}

export interface Tile extends v.InferInput<typeof tileSchema> {}

export interface View extends v.InferInput<typeof viewSchema> {}
