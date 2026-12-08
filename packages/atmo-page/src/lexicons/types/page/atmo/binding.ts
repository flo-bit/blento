import type {} from '@atcute/lexicons';
import * as v from '@atcute/lexicons/validations';

const _documentsSchema = /*#__PURE__*/ v.object({
	$type: /*#__PURE__*/ v.optional(/*#__PURE__*/ v.literal('page.atmo.binding#documents')),
	/**
	 * The site's item page for these records: a `page.atmo.page` whose path has a parameter. Items link to it with the record key as the parameter. Absent: items link to the record's own URL.
	 */
	itemPage: /*#__PURE__*/ v.optional(/*#__PURE__*/ v.resourceUriString()),
	/**
	 * Only documents whose `site` is this publication.
	 */
	publication: /*#__PURE__*/ v.optional(/*#__PURE__*/ v.resourceUriString()),
	/**
	 * Item rendering hint. `card`: each document as a card; `compact`: titles and dates only. Unknown or absent: the renderer's default list.
	 * @maxLength 64
	 */
	view: /*#__PURE__*/ v.optional(
		/*#__PURE__*/ v.constrain(/*#__PURE__*/ v.string<'card' | 'compact' | (string & {})>(), [
			/*#__PURE__*/ v.stringLength(0, 64)
		])
	)
});
const _itemsSchema = /*#__PURE__*/ v.object({
	$type: /*#__PURE__*/ v.optional(/*#__PURE__*/ v.literal('page.atmo.binding#items')),
	/**
	 * Dotted path to the array in the output, for example `feed` or `thread.replies`.
	 * @maxLength 128
	 */
	path: /*#__PURE__*/ v.constrain(/*#__PURE__*/ v.string(), [/*#__PURE__*/ v.stringLength(0, 128)]),
	/**
	 * Item rendering hint. `post`: a Bluesky post with its text and media; `media`: only the media; `cover`: an image-first tile (album, poster); `profile`: an account; `grid`/`cinema`: dense image layouts; `upcoming`: events (or RSVPs to events) not yet over, soonest first. Unknown or absent: the renderer's default for the item type.
	 * @maxLength 64
	 */
	view: /*#__PURE__*/ v.optional(
		/*#__PURE__*/ v.constrain(
			/*#__PURE__*/ v.string<
				| 'card'
				| 'cinema'
				| 'compact'
				| 'cover'
				| 'grid'
				| 'media'
				| 'post'
				| 'profile'
				| 'upcoming'
				| (string & {})
			>(),
			[/*#__PURE__*/ v.stringLength(0, 64)]
		)
	)
});
const _recordsSchema = /*#__PURE__*/ v.object({
	$type: /*#__PURE__*/ v.optional(/*#__PURE__*/ v.literal('page.atmo.binding#records')),
	/**
	 * The site's item page for these records: a `page.atmo.page` whose path has a parameter. Items link to it with the record key as the parameter. Absent: items link to the record's own URL.
	 */
	itemPage: /*#__PURE__*/ v.optional(/*#__PURE__*/ v.resourceUriString()),
	/**
	 * Item rendering hint. `post`: a Bluesky post with its text and media; `media`: only the media; `cover`: an image-first tile (album, poster); `profile`: an account; `grid`/`cinema`: dense image layouts; `upcoming`: events (or RSVPs to events) not yet over, soonest first. Unknown or absent: the renderer's default for the item type.
	 * @maxLength 64
	 */
	view: /*#__PURE__*/ v.optional(
		/*#__PURE__*/ v.constrain(
			/*#__PURE__*/ v.string<
				| 'card'
				| 'cinema'
				| 'compact'
				| 'cover'
				| 'grid'
				| 'media'
				| 'post'
				| 'profile'
				| 'upcoming'
				| (string & {})
			>(),
			[/*#__PURE__*/ v.stringLength(0, 64)]
		)
	)
});
type documents$schematype = typeof _documentsSchema;
type items$schematype = typeof _itemsSchema;
type records$schematype = typeof _recordsSchema;

export interface documentsSchema extends documents$schematype {}

export interface itemsSchema extends items$schematype {}

export interface recordsSchema extends records$schematype {}
export const documentsSchema = _documentsSchema as documentsSchema;
export const itemsSchema = _itemsSchema as itemsSchema;
export const recordsSchema = _recordsSchema as recordsSchema;

export interface Documents extends v.InferInput<typeof documentsSchema> {}

export interface Items extends v.InferInput<typeof itemsSchema> {}

export interface Records extends v.InferInput<typeof recordsSchema> {}
