import type {} from '@atcute/lexicons';
import * as v from '@atcute/lexicons/validations';

const _mainSchema = /*#__PURE__*/ v.object({
	$type: /*#__PURE__*/ v.optional(/*#__PURE__*/ v.literal('app.blento.content.blueskyMedia')),
	/**
	 * An `app.bsky.embed.images#viewImage`.
	 */
	image: /*#__PURE__*/ v.optional(/*#__PURE__*/ v.unknown()),
	/**
	 * Link to the post.
	 */
	uri: /*#__PURE__*/ v.optional(/*#__PURE__*/ v.genericUriString()),
	/**
	 * An `app.bsky.embed.video#view`.
	 */
	video: /*#__PURE__*/ v.optional(/*#__PURE__*/ v.unknown())
});
type main$schematype = typeof _mainSchema;

export interface mainSchema extends main$schematype {}
export const mainSchema = _mainSchema as mainSchema;

export interface Main extends v.InferInput<typeof mainSchema> {}
