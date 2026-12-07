import type {} from '@atcute/lexicons';
import * as v from '@atcute/lexicons/validations';
import * as PageAtmoTheme from './theme.js';

const _buttonSchema = /*#__PURE__*/ v.object({
	$type: /*#__PURE__*/ v.optional(/*#__PURE__*/ v.literal('page.atmo.presentation#button'))
});
const _effectSchema = /*#__PURE__*/ v.object({
	$type: /*#__PURE__*/ v.optional(/*#__PURE__*/ v.literal('page.atmo.presentation#effect')),
	/**
	 * Unknown values: plain text.
	 * @maxLength 64
	 */
	effect: /*#__PURE__*/ v.optional(
		/*#__PURE__*/ v.constrain(/*#__PURE__*/ v.string<'fluid' | (string & {})>(), [
			/*#__PURE__*/ v.stringLength(0, 64)
		])
	),
	/**
	 * Text size as a percentage of the node's width.
	 * @minimum 1
	 * @maximum 100
	 */
	scale: /*#__PURE__*/ v.optional(
		/*#__PURE__*/ v.constrain(/*#__PURE__*/ v.integer(), [/*#__PURE__*/ v.integerRange(1, 100)])
	)
});
const _headingSchema = /*#__PURE__*/ v.object({
	$type: /*#__PURE__*/ v.optional(/*#__PURE__*/ v.literal('page.atmo.presentation#heading'))
});
const _iconSchema = /*#__PURE__*/ v.object({
	$type: /*#__PURE__*/ v.optional(/*#__PURE__*/ v.literal('page.atmo.presentation#icon')),
	/**
	 * Colour of the icon's tile, for example a brand colour the renderer does not know.
	 */
	get color() {
		return /*#__PURE__*/ v.optional(PageAtmoTheme.colorSchema);
	},
	/**
	 * Which icon to show. Unknown or absent: the link's own icon, or a generic one.
	 * @maxLength 64
	 */
	platform: /*#__PURE__*/ v.optional(
		/*#__PURE__*/ v.constrain(
			/*#__PURE__*/ v.string<
				| 'bluesky'
				| 'discord'
				| 'facebook'
				| 'germ'
				| 'github'
				| 'instagram'
				| 'kofi'
				| 'linkedin'
				| 'mail'
				| 'mastodon'
				| 'patreon'
				| 'pinterest'
				| 'reddit'
				| 'signal'
				| 'soundcloud'
				| 'spotify'
				| 'tangled'
				| 'telegram'
				| 'threads'
				| 'tiktok'
				| 'twitch'
				| 'x'
				| 'youtube'
				| (string & {})
			>(),
			[/*#__PURE__*/ v.stringLength(0, 64)]
		)
	)
});
const _imageSchema = /*#__PURE__*/ v.object({
	$type: /*#__PURE__*/ v.optional(/*#__PURE__*/ v.literal('page.atmo.presentation#image')),
	/**
	 * Invert the image's colours when the page shows a dark scheme, for example a black-on-white drawing. Renderers may ignore it. Default false.
	 */
	invertInDark: /*#__PURE__*/ v.optional(/*#__PURE__*/ v.boolean())
});
const _profileSchema = /*#__PURE__*/ v.object({
	$type: /*#__PURE__*/ v.optional(/*#__PURE__*/ v.literal('page.atmo.presentation#profile')),
	/**
	 * `side`: on wide screens the profile sits beside the rest of the page. Otherwise, and for unknown values, it stacks at its place in the page.
	 * @maxLength 32
	 */
	position: /*#__PURE__*/ v.optional(
		/*#__PURE__*/ v.constrain(/*#__PURE__*/ v.string<'side' | 'top' | (string & {})>(), [
			/*#__PURE__*/ v.stringLength(0, 32)
		])
	)
});
type button$schematype = typeof _buttonSchema;
type effect$schematype = typeof _effectSchema;
type heading$schematype = typeof _headingSchema;
type icon$schematype = typeof _iconSchema;
type image$schematype = typeof _imageSchema;
type profile$schematype = typeof _profileSchema;

export interface buttonSchema extends button$schematype {}

export interface effectSchema extends effect$schematype {}

export interface headingSchema extends heading$schematype {}

export interface iconSchema extends icon$schematype {}

export interface imageSchema extends image$schematype {}

export interface profileSchema extends profile$schematype {}
export const buttonSchema = _buttonSchema as buttonSchema;
export const effectSchema = _effectSchema as effectSchema;
export const headingSchema = _headingSchema as headingSchema;
export const iconSchema = _iconSchema as iconSchema;
export const imageSchema = _imageSchema as imageSchema;
export const profileSchema = _profileSchema as profileSchema;

export interface Button extends v.InferInput<typeof buttonSchema> {}

export interface Effect extends v.InferInput<typeof effectSchema> {}

export interface Heading extends v.InferInput<typeof headingSchema> {}

export interface Icon extends v.InferInput<typeof iconSchema> {}

export interface Image extends v.InferInput<typeof imageSchema> {}

export interface Profile extends v.InferInput<typeof profileSchema> {}
