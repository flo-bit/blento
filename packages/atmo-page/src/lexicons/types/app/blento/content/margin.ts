import type {} from '@atcute/lexicons';
import * as v from '@atcute/lexicons/validations';

const _mainSchema = /*#__PURE__*/ v.object({
	$type: /*#__PURE__*/ v.optional(/*#__PURE__*/ v.literal('app.blento.content.margin')),
	showAnnotations: /*#__PURE__*/ v.optional(/*#__PURE__*/ v.boolean()),
	showBookmarks: /*#__PURE__*/ v.optional(/*#__PURE__*/ v.boolean()),
	showHighlights: /*#__PURE__*/ v.optional(/*#__PURE__*/ v.boolean())
});
type main$schematype = typeof _mainSchema;

export interface mainSchema extends main$schematype {}
export const mainSchema = _mainSchema as mainSchema;

export interface Main extends v.InferInput<typeof mainSchema> {}
