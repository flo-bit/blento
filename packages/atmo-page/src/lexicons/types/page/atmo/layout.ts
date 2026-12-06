import type {} from '@atcute/lexicons';
import * as v from '@atcute/lexicons/validations';

const _flowSchema = /*#__PURE__*/ v.object({
	$type: /*#__PURE__*/ v.optional(/*#__PURE__*/ v.literal('page.atmo.layout#flow')),
	/**
	 * Cross-axis alignment. Default `stretch`.
	 * @maxLength 32
	 */
	align: /*#__PURE__*/ v.optional(
		/*#__PURE__*/ v.constrain(
			/*#__PURE__*/ v.string<'center' | 'end' | 'start' | 'stretch' | (string & {})>(),
			[/*#__PURE__*/ v.stringLength(0, 32)]
		)
	),
	/**
	 * Default `vertical`.
	 * @maxLength 32
	 */
	direction: /*#__PURE__*/ v.optional(
		/*#__PURE__*/ v.constrain(/*#__PURE__*/ v.string<'horizontal' | 'vertical' | (string & {})>(), [
			/*#__PURE__*/ v.stringLength(0, 32)
		])
	),
	/**
	 * Whether a horizontal flow wraps. Default false.
	 */
	wrap: /*#__PURE__*/ v.optional(/*#__PURE__*/ v.boolean())
});
const _gridSchema = /*#__PURE__*/ v.object({
	$type: /*#__PURE__*/ v.optional(/*#__PURE__*/ v.literal('page.atmo.layout#grid')),
	/**
	 * The narrow arrangement. Absent: 4 columns.
	 */
	get default() {
		return /*#__PURE__*/ v.optional(gridModeSchema);
	},
	/**
	 * `square`: a row is as tall as a column is wide (bento). `auto`: rows follow their content. Default `auto`.
	 * @maxLength 32
	 */
	rows: /*#__PURE__*/ v.optional(
		/*#__PURE__*/ v.constrain(/*#__PURE__*/ v.string<'auto' | 'square' | (string & {})>(), [
			/*#__PURE__*/ v.stringLength(0, 32)
		])
	),
	/**
	 * Used when the renderer has enough width. Absent: same as `default`.
	 */
	get wide() {
		return /*#__PURE__*/ v.optional(gridModeSchema);
	}
});
const _gridModeSchema = /*#__PURE__*/ v.object({
	$type: /*#__PURE__*/ v.optional(/*#__PURE__*/ v.literal('page.atmo.layout#gridMode')),
	/**
	 * @minimum 1
	 * @maximum 48
	 */
	columns: /*#__PURE__*/ v.constrain(/*#__PURE__*/ v.integer(), [
		/*#__PURE__*/ v.integerRange(1, 48)
	])
});
type flow$schematype = typeof _flowSchema;
type grid$schematype = typeof _gridSchema;
type gridMode$schematype = typeof _gridModeSchema;

export interface flowSchema extends flow$schematype {}

export interface gridSchema extends grid$schematype {}

export interface gridModeSchema extends gridMode$schematype {}
export const flowSchema = _flowSchema as flowSchema;
export const gridSchema = _gridSchema as gridSchema;
export const gridModeSchema = _gridModeSchema as gridModeSchema;

export interface Flow extends v.InferInput<typeof flowSchema> {}

export interface Grid extends v.InferInput<typeof gridSchema> {}

export interface GridMode extends v.InferInput<typeof gridModeSchema> {}
