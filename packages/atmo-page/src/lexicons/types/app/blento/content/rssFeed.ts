import type {} from '@atcute/lexicons';
import * as v from '@atcute/lexicons/validations';

const _mainSchema = /*#__PURE__*/ v.object({
	$type: /*#__PURE__*/ v.optional(/*#__PURE__*/ v.literal('app.blento.content.rssFeed')),
	feedUrl: /*#__PURE__*/ v.optional(/*#__PURE__*/ v.genericUriString()),
	itemCount: /*#__PURE__*/ v.optional(/*#__PURE__*/ v.integer()),
	showDescription: /*#__PURE__*/ v.optional(/*#__PURE__*/ v.boolean()),
	/**
	 * @maxLength 300000
	 */
	title: /*#__PURE__*/ v.optional(
		/*#__PURE__*/ v.constrain(/*#__PURE__*/ v.string(), [/*#__PURE__*/ v.stringLength(0, 300000)])
	)
});
type main$schematype = typeof _mainSchema;

export interface mainSchema extends main$schematype {}
export const mainSchema = _mainSchema as mainSchema;

export interface Main extends v.InferInput<typeof mainSchema> {}
