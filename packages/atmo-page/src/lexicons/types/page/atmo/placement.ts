import type {} from '@atcute/lexicons';
import * as v from '@atcute/lexicons/validations';

const _cellSchema = /*#__PURE__*/ v.object({
	$type: /*#__PURE__*/ v.optional(/*#__PURE__*/ v.literal('page.atmo.placement#cell')),
	/**
	 * Default 1.
	 * @minimum 1
	 */
	height: /*#__PURE__*/ v.optional(
		/*#__PURE__*/ v.constrain(/*#__PURE__*/ v.integer(), [/*#__PURE__*/ v.integerRange(1)])
	),
	/**
	 * Default 1.
	 * @minimum 1
	 */
	width: /*#__PURE__*/ v.optional(
		/*#__PURE__*/ v.constrain(/*#__PURE__*/ v.integer(), [/*#__PURE__*/ v.integerRange(1)])
	),
	/**
	 * @minimum 0
	 */
	x: /*#__PURE__*/ v.optional(/*#__PURE__*/ v.integer()),
	/**
	 * @minimum 0
	 */
	y: /*#__PURE__*/ v.optional(/*#__PURE__*/ v.integer())
});
const _gridCellSchema = /*#__PURE__*/ v.object({
	$type: /*#__PURE__*/ v.optional(/*#__PURE__*/ v.literal('page.atmo.placement#gridCell')),
	/**
	 * The narrow, always-available arrangement.
	 */
	get default() {
		return cellSchema;
	},
	get wide() {
		return /*#__PURE__*/ v.optional(cellSchema);
	}
});
type cell$schematype = typeof _cellSchema;
type gridCell$schematype = typeof _gridCellSchema;

export interface cellSchema extends cell$schematype {}

export interface gridCellSchema extends gridCell$schematype {}
export const cellSchema = _cellSchema as cellSchema;
export const gridCellSchema = _gridCellSchema as gridCellSchema;

export interface Cell extends v.InferInput<typeof cellSchema> {}

export interface GridCell extends v.InferInput<typeof gridCellSchema> {}
