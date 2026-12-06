import type {} from '@atcute/lexicons';
import * as v from '@atcute/lexicons/validations';
import type {} from '@atcute/lexicons/ambient';
import * as PageAtmoDefs from './defs.js';
import * as PageAtmoTheme from './theme.js';

const _mainSchema = /*#__PURE__*/ v.record(
	/*#__PURE__*/ v.string(),
	/*#__PURE__*/ v.object({
		$type: /*#__PURE__*/ v.literal('page.atmo.site'),
		/**
		 * Author-chosen public origin, without a trailing slash. Never set by a host on its own.
		 */
		canonicalUrl: /*#__PURE__*/ v.optional(/*#__PURE__*/ v.genericUriString()),
		/**
		 * Plain-text description. Absent: the owner's Bluesky description. An empty string means no description.
		 * @maxLength 30000
		 * @maxGraphemes 3000
		 */
		description: /*#__PURE__*/ v.optional(
			/*#__PURE__*/ v.constrain(/*#__PURE__*/ v.string(), [
				/*#__PURE__*/ v.stringLength(0, 30000),
				/*#__PURE__*/ v.stringGraphemes(0, 3000)
			])
		),
		/**
		 * The `page.atmo.page` record, in the same repository, that is served at `/`.
		 */
		home: /*#__PURE__*/ v.resourceUriString(),
		/**
		 * Site icon. Absent: the owner's Bluesky avatar.
		 */
		get icon() {
			return /*#__PURE__*/ v.optional(PageAtmoDefs.imageSchema);
		},
		/**
		 * Site name. Absent: the owner's Bluesky display name, then the handle.
		 * @maxLength 1280
		 * @maxGraphemes 128
		 */
		name: /*#__PURE__*/ v.optional(
			/*#__PURE__*/ v.constrain(/*#__PURE__*/ v.string(), [
				/*#__PURE__*/ v.stringLength(0, 1280),
				/*#__PURE__*/ v.stringGraphemes(0, 128)
			])
		),
		/**
		 * Ordered header navigation. A header is shown if and only if this array is non-empty.
		 * @maxLength 32
		 */
		get navigation() {
			return /*#__PURE__*/ v.optional(
				/*#__PURE__*/ v.constrain(/*#__PURE__*/ v.array(PageAtmoDefs.navItemSchema), [
					/*#__PURE__*/ v.arrayLength(0, 32)
				])
			);
		},
		get openGraphImage() {
			return /*#__PURE__*/ v.optional(PageAtmoDefs.imageSchema);
		},
		/**
		 * Optional `site.standard.publication` this site publishes as. Never needed to render the site.
		 */
		publication: /*#__PURE__*/ v.optional(/*#__PURE__*/ v.resourceUriString()),
		get theme() {
			return /*#__PURE__*/ v.optional(PageAtmoTheme.inlineSchema);
		},
		updatedAt: /*#__PURE__*/ v.optional(/*#__PURE__*/ v.datetimeString())
	})
);
type main$schematype = typeof _mainSchema;

export interface mainSchema extends main$schematype {}
export const mainSchema = _mainSchema as mainSchema;

export interface Main extends v.InferInput<typeof mainSchema> {}
declare module '@atcute/lexicons/ambient' {
	interface Records {
		'page.atmo.site': mainSchema;
	}
}
