import type {} from '@atcute/lexicons';
import * as v from '@atcute/lexicons/validations';
import type {} from '@atcute/lexicons/ambient';
import * as PageAtmoDefs from './defs.js';
import * as PageAtmoTheme from './theme.js';

const _mainSchema = /*#__PURE__*/ v.record(
	/*#__PURE__*/ v.tidString(),
	/*#__PURE__*/ v.object({
		$type: /*#__PURE__*/ v.literal('page.atmo.page'),
		/**
		 * @maxLength 30000
		 * @maxGraphemes 3000
		 */
		description: /*#__PURE__*/ v.optional(
			/*#__PURE__*/ v.constrain(/*#__PURE__*/ v.string(), [
				/*#__PURE__*/ v.stringLength(0, 30000),
				/*#__PURE__*/ v.stringGraphemes(0, 3000)
			])
		),
		get icon() {
			return /*#__PURE__*/ v.optional(PageAtmoDefs.imageSchema);
		},
		get openGraphImage() {
			return /*#__PURE__*/ v.optional(PageAtmoDefs.imageSchema);
		},
		/**
		 * Path within the site: leading `/`, no trailing slash except `/`, no query or fragment. A segment starting with `:` is a route parameter (item pages, for example `/blog/:rkey`); `*` is reserved. Static paths win over parameterised ones; on a collision the lowest record key wins. A page without a path is not routable. The site's home page is always served at `/`.
		 * @maxLength 512
		 */
		path: /*#__PURE__*/ v.optional(
			/*#__PURE__*/ v.constrain(/*#__PURE__*/ v.string(), [/*#__PURE__*/ v.stringLength(0, 512)])
		),
		/**
		 * Editor hint: the starting option this page was created from. Renderers never depend on it.
		 * @maxLength 64
		 */
		preset: /*#__PURE__*/ v.optional(
			/*#__PURE__*/ v.constrain(
				/*#__PURE__*/ v.string<'bento' | 'links' | 'sections' | (string & {})>(),
				[/*#__PURE__*/ v.stringLength(0, 64)]
			)
		),
		/**
		 * The page's top-level nodes, in display order.
		 * @maxLength 64
		 */
		get sections() {
			return /*#__PURE__*/ v.optional(
				/*#__PURE__*/ v.constrain(/*#__PURE__*/ v.array(PageAtmoDefs.nodeSchema), [
					/*#__PURE__*/ v.arrayLength(0, 64)
				])
			);
		},
		/**
		 * The `page.atmo.site` record, in the same repository, this page belongs to.
		 */
		site: /*#__PURE__*/ v.resourceUriString(),
		/**
		 * Overrides the site theme field by field (shallow).
		 */
		get theme() {
			return /*#__PURE__*/ v.optional(PageAtmoTheme.inlineSchema);
		},
		/**
		 * Absent on the home page: the site name.
		 * @maxLength 1280
		 * @maxGraphemes 128
		 */
		title: /*#__PURE__*/ v.optional(
			/*#__PURE__*/ v.constrain(/*#__PURE__*/ v.string(), [
				/*#__PURE__*/ v.stringLength(0, 1280),
				/*#__PURE__*/ v.stringGraphemes(0, 128)
			])
		),
		updatedAt: /*#__PURE__*/ v.optional(/*#__PURE__*/ v.datetimeString())
	})
);
type main$schematype = typeof _mainSchema;

export interface mainSchema extends main$schematype {}
export const mainSchema = _mainSchema as mainSchema;

export interface Main extends v.InferInput<typeof mainSchema> {}
declare module '@atcute/lexicons/ambient' {
	interface Records {
		'page.atmo.page': mainSchema;
	}
}
