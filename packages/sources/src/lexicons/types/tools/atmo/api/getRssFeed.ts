import type {} from '@atcute/lexicons';
import * as v from '@atcute/lexicons/validations';
import type {} from '@atcute/lexicons/ambient';

const _feedSchema = /*#__PURE__*/ v.object({
	$type: /*#__PURE__*/ v.optional(/*#__PURE__*/ v.literal('tools.atmo.api.getRssFeed#feed')),
	/**
	 * The website the feed belongs to.
	 * @maxLength 2048
	 */
	link: /*#__PURE__*/ v.optional(
		/*#__PURE__*/ v.constrain(/*#__PURE__*/ v.genericUriString(), [
			/*#__PURE__*/ v.stringLength(0, 2048)
		])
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
	 * The address the feed was finally read from, after redirects.
	 * @maxLength 2048
	 */
	url: /*#__PURE__*/ v.constrain(/*#__PURE__*/ v.genericUriString(), [
		/*#__PURE__*/ v.stringLength(0, 2048)
	])
});
const _itemSchema = /*#__PURE__*/ v.object({
	$type: /*#__PURE__*/ v.optional(/*#__PURE__*/ v.literal('tools.atmo.api.getRssFeed#item')),
	/**
	 * Published, or else updated. Absent when the feed gives no readable date.
	 */
	date: /*#__PURE__*/ v.optional(/*#__PURE__*/ v.datetimeString()),
	/**
	 * From the item's image enclosure, media tags, or the first image in its content.
	 * @maxLength 2048
	 */
	image: /*#__PURE__*/ v.optional(
		/*#__PURE__*/ v.constrain(/*#__PURE__*/ v.genericUriString(), [
			/*#__PURE__*/ v.stringLength(0, 2048)
		])
	),
	/**
	 * The item's page, absolute.
	 * @maxLength 2048
	 */
	link: /*#__PURE__*/ v.constrain(/*#__PURE__*/ v.genericUriString(), [
		/*#__PURE__*/ v.stringLength(0, 2048)
	]),
	/**
	 * Plain text without markup, cut to 500 characters.
	 * @maxLength 5000
	 * @maxGraphemes 500
	 */
	summary: /*#__PURE__*/ v.optional(
		/*#__PURE__*/ v.constrain(/*#__PURE__*/ v.string(), [
			/*#__PURE__*/ v.stringLength(0, 5000),
			/*#__PURE__*/ v.stringGraphemes(0, 500)
		])
	),
	/**
	 * Plain text.
	 * @maxLength 3000
	 * @maxGraphemes 300
	 */
	title: /*#__PURE__*/ v.constrain(/*#__PURE__*/ v.string(), [
		/*#__PURE__*/ v.stringLength(0, 3000),
		/*#__PURE__*/ v.stringGraphemes(0, 300)
	])
});
const _mainSchema = /*#__PURE__*/ v.query('tools.atmo.api.getRssFeed', {
	params: /*#__PURE__*/ v.object({
		/**
		 * @minimum 1
		 * @maximum 50
		 * @default 10
		 */
		limit: /*#__PURE__*/ v.optional(
			/*#__PURE__*/ v.constrain(/*#__PURE__*/ v.integer(), [/*#__PURE__*/ v.integerRange(1, 50)]),
			10
		),
		/**
		 * The feed address.
		 * @maxLength 2048
		 */
		url: /*#__PURE__*/ v.constrain(/*#__PURE__*/ v.genericUriString(), [
			/*#__PURE__*/ v.stringLength(0, 2048)
		])
	}),
	output: {
		type: 'lex',
		schema: /*#__PURE__*/ v.object({
			get feed() {
				return feedSchema;
			},
			/**
			 * @maxLength 50
			 */
			get items() {
				return /*#__PURE__*/ v.constrain(/*#__PURE__*/ v.array(itemSchema), [
					/*#__PURE__*/ v.arrayLength(0, 50)
				]);
			}
		})
	}
});
type feed$schematype = typeof _feedSchema;
type item$schematype = typeof _itemSchema;
type main$schematype = typeof _mainSchema;

export interface feedSchema extends feed$schematype {}

export interface itemSchema extends item$schematype {}

export interface mainSchema extends main$schematype {}
export const feedSchema = _feedSchema as feedSchema;
export const itemSchema = _itemSchema as itemSchema;
export const mainSchema = _mainSchema as mainSchema;

export interface Feed extends v.InferInput<typeof feedSchema> {}

export interface Item extends v.InferInput<typeof itemSchema> {}

export interface $params extends v.InferInput<mainSchema['params']> {}

export interface $output extends v.InferXRPCBodyInput<mainSchema['output']> {}
declare module '@atcute/lexicons/ambient' {
	interface XRPCQueries {
		'tools.atmo.api.getRssFeed': mainSchema;
	}
}
