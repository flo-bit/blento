import type {} from '@atcute/lexicons';
import * as v from '@atcute/lexicons/validations';
import * as PageAtmoDefs from '../../../page/atmo/defs.js';

const _mainSchema = /*#__PURE__*/ v.object({
	$type: /*#__PURE__*/ v.optional(/*#__PURE__*/ v.literal('app.blento.content.rawImage')),
	/**
	 * @maxLength 300000
	 */
	alt: /*#__PURE__*/ v.optional(
		/*#__PURE__*/ v.constrain(/*#__PURE__*/ v.string(), [/*#__PURE__*/ v.stringLength(0, 300000)])
	),
	get aspectRatio() {
		return /*#__PURE__*/ v.optional(PageAtmoDefs.aspectRatioSchema);
	},
	/**
	 * @maxSize 100000000
	 */
	image: /*#__PURE__*/ v.optional(
		/*#__PURE__*/ v.constrain(/*#__PURE__*/ v.blob(), [/*#__PURE__*/ v.blobSize(100000000)])
	)
});
type main$schematype = typeof _mainSchema;

export interface mainSchema extends main$schematype {}
export const mainSchema = _mainSchema as mainSchema;

export interface Main extends v.InferInput<typeof mainSchema> {}
