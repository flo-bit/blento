import type {} from '@atcute/lexicons';
import * as v from '@atcute/lexicons/validations';

const _mainSchema = /*#__PURE__*/ v.object({
	$type: /*#__PURE__*/ v.optional(/*#__PURE__*/ v.literal('app.blento.content.drawing')),
	locked: /*#__PURE__*/ v.optional(/*#__PURE__*/ v.boolean()),
	strokeWidth: /*#__PURE__*/ v.optional(/*#__PURE__*/ v.integer()),
	/**
	 * JSON array of strokes, each `{ points: [x, y, pressure][], size }`.
	 * @maxLength 300000
	 */
	strokes: /*#__PURE__*/ v.optional(
		/*#__PURE__*/ v.constrain(/*#__PURE__*/ v.string(), [/*#__PURE__*/ v.stringLength(0, 300000)])
	),
	/**
	 * @maxLength 300000
	 */
	viewBox: /*#__PURE__*/ v.optional(
		/*#__PURE__*/ v.constrain(/*#__PURE__*/ v.string(), [/*#__PURE__*/ v.stringLength(0, 300000)])
	)
});
type main$schematype = typeof _mainSchema;

export interface mainSchema extends main$schematype {}
export const mainSchema = _mainSchema as mainSchema;

export interface Main extends v.InferInput<typeof mainSchema> {}
