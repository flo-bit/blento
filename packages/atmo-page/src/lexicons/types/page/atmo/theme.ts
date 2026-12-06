import type {} from '@atcute/lexicons';
import * as v from '@atcute/lexicons/validations';

const _colorSchema = /*#__PURE__*/ v.object({
	$type: /*#__PURE__*/ v.optional(/*#__PURE__*/ v.literal('page.atmo.theme#color')),
	/**
	 * @minimum 0
	 * @maximum 255
	 */
	b: /*#__PURE__*/ v.constrain(/*#__PURE__*/ v.integer(), [/*#__PURE__*/ v.integerRange(0, 255)]),
	/**
	 * @minimum 0
	 * @maximum 255
	 */
	g: /*#__PURE__*/ v.constrain(/*#__PURE__*/ v.integer(), [/*#__PURE__*/ v.integerRange(0, 255)]),
	/**
	 * Palette name hint, for example `pink` or `stone`.
	 * @maxLength 64
	 */
	name: /*#__PURE__*/ v.optional(
		/*#__PURE__*/ v.constrain(/*#__PURE__*/ v.string(), [/*#__PURE__*/ v.stringLength(0, 64)])
	),
	/**
	 * @minimum 0
	 * @maximum 255
	 */
	r: /*#__PURE__*/ v.constrain(/*#__PURE__*/ v.integer(), [/*#__PURE__*/ v.integerRange(0, 255)])
});
const _fontSchema = /*#__PURE__*/ v.object({
	$type: /*#__PURE__*/ v.optional(/*#__PURE__*/ v.literal('page.atmo.theme#font')),
	/**
	 * @maxLength 128
	 */
	family: /*#__PURE__*/ v.optional(
		/*#__PURE__*/ v.constrain(/*#__PURE__*/ v.string(), [/*#__PURE__*/ v.stringLength(0, 128)])
	),
	/**
	 * Default `sans`.
	 * @maxLength 32
	 */
	generic: /*#__PURE__*/ v.optional(
		/*#__PURE__*/ v.constrain(
			/*#__PURE__*/ v.string<'mono' | 'rounded' | 'sans' | 'serif' | (string & {})>(),
			[/*#__PURE__*/ v.stringLength(0, 32)]
		)
	)
});
const _inlineSchema = /*#__PURE__*/ v.object({
	$type: /*#__PURE__*/ v.optional(/*#__PURE__*/ v.literal('page.atmo.theme#inline')),
	get accent() {
		return /*#__PURE__*/ v.optional(colorSchema);
	},
	/**
	 * The neutral tint that backgrounds, surfaces and text are derived from.
	 */
	get base() {
		return /*#__PURE__*/ v.optional(colorSchema);
	},
	get bodyFont() {
		return /*#__PURE__*/ v.optional(fontSchema);
	},
	/**
	 * Default `lg`.
	 * @maxLength 32
	 */
	buttonRadius: /*#__PURE__*/ v.optional(
		/*#__PURE__*/ v.constrain(
			/*#__PURE__*/ v.string<'full' | 'lg' | 'md' | 'none' | 'sm' | 'xl' | (string & {})>(),
			[/*#__PURE__*/ v.stringLength(0, 32)]
		)
	),
	/**
	 * Default `lg`.
	 * @maxLength 32
	 */
	cardRadius: /*#__PURE__*/ v.optional(
		/*#__PURE__*/ v.constrain(
			/*#__PURE__*/ v.string<'full' | 'lg' | 'md' | 'none' | 'sm' | 'xl' | (string & {})>(),
			[/*#__PURE__*/ v.stringLength(0, 32)]
		)
	),
	/**
	 * Default `normal`.
	 * @maxLength 32
	 */
	density: /*#__PURE__*/ v.optional(
		/*#__PURE__*/ v.constrain(
			/*#__PURE__*/ v.string<'compact' | 'normal' | 'spacious' | (string & {})>(),
			[/*#__PURE__*/ v.stringLength(0, 32)]
		)
	),
	get headingFont() {
		return /*#__PURE__*/ v.optional(fontSchema);
	},
	/**
	 * Versioned preset id. A renderer that does not know it uses the stored values alone.
	 * @maxLength 64
	 */
	preset: /*#__PURE__*/ v.optional(
		/*#__PURE__*/ v.constrain(
			/*#__PURE__*/ v.string<'classic-1' | 'minimal-1' | 'mono-1' | 'playful-1' | (string & {})>(),
			[/*#__PURE__*/ v.stringLength(0, 64)]
		)
	),
	/**
	 * Default `auto`.
	 * @maxLength 32
	 */
	scheme: /*#__PURE__*/ v.optional(
		/*#__PURE__*/ v.constrain(/*#__PURE__*/ v.string<'auto' | 'dark' | 'light' | (string & {})>(), [
			/*#__PURE__*/ v.stringLength(0, 32)
		])
	),
	/**
	 * Card surface style. Default `flat`.
	 * @maxLength 32
	 */
	surface: /*#__PURE__*/ v.optional(
		/*#__PURE__*/ v.constrain(
			/*#__PURE__*/ v.string<'bordered' | 'elevated' | 'flat' | (string & {})>(),
			[/*#__PURE__*/ v.stringLength(0, 32)]
		)
	)
});
type color$schematype = typeof _colorSchema;
type font$schematype = typeof _fontSchema;
type inline$schematype = typeof _inlineSchema;

export interface colorSchema extends color$schematype {}

export interface fontSchema extends font$schematype {}

export interface inlineSchema extends inline$schematype {}
export const colorSchema = _colorSchema as colorSchema;
export const fontSchema = _fontSchema as fontSchema;
export const inlineSchema = _inlineSchema as inlineSchema;

export interface Color extends v.InferInput<typeof colorSchema> {}

export interface Font extends v.InferInput<typeof fontSchema> {}

export interface Inline extends v.InferInput<typeof inlineSchema> {}
