import type {} from '@atcute/lexicons';
import * as v from '@atcute/lexicons/validations';
import type {} from '@atcute/lexicons/ambient';
import * as ToolsAtmoApiDefs from './defs.js';

const _mainSchema = /*#__PURE__*/ v.query('tools.atmo.api.getGithubProfile', {
	params: /*#__PURE__*/ v.object({
		/**
		 * A GitHub user or organisation login, without \@.
		 * @maxLength 39
		 */
		user: /*#__PURE__*/ v.constrain(/*#__PURE__*/ v.string(), [/*#__PURE__*/ v.stringLength(0, 39)])
	}),
	output: {
		type: 'lex',
		schema: /*#__PURE__*/ v.object({
			/**
			 * @maxLength 2048
			 */
			avatar: /*#__PURE__*/ v.optional(
				/*#__PURE__*/ v.constrain(/*#__PURE__*/ v.genericUriString(), [
					/*#__PURE__*/ v.stringLength(0, 2048)
				])
			),
			/**
			 * Absent when GitHub did not say.
			 * @minimum 0
			 */
			followers: /*#__PURE__*/ v.optional(/*#__PURE__*/ v.integer()),
			/**
			 * The login as GitHub spells it.
			 * @maxLength 39
			 */
			login: /*#__PURE__*/ v.constrain(/*#__PURE__*/ v.string(), [
				/*#__PURE__*/ v.stringLength(0, 39)
			]),
			/**
			 * @maxLength 640
			 * @maxGraphemes 64
			 */
			name: /*#__PURE__*/ v.optional(
				/*#__PURE__*/ v.constrain(/*#__PURE__*/ v.string(), [
					/*#__PURE__*/ v.stringLength(0, 640),
					/*#__PURE__*/ v.stringGraphemes(0, 64)
				])
			),
			/**
			 * Contributions in the last year, as GitHub counts them.
			 * @minimum 0
			 */
			totalContributions: /*#__PURE__*/ v.integer(),
			/**
			 * The profile page.
			 * @maxLength 2048
			 */
			url: /*#__PURE__*/ v.constrain(/*#__PURE__*/ v.genericUriString(), [
				/*#__PURE__*/ v.stringLength(0, 2048)
			]),
			/**
			 * Oldest week first.
			 * @maxLength 54
			 */
			get weeks() {
				return /*#__PURE__*/ v.constrain(
					/*#__PURE__*/ v.array(ToolsAtmoApiDefs.githubContributionWeekSchema),
					[/*#__PURE__*/ v.arrayLength(0, 54)]
				);
			}
		})
	}
});
type main$schematype = typeof _mainSchema;

export interface mainSchema extends main$schematype {}
export const mainSchema = _mainSchema as mainSchema;

export interface $params extends v.InferInput<mainSchema['params']> {}

export interface $output extends v.InferXRPCBodyInput<mainSchema['output']> {}
declare module '@atcute/lexicons/ambient' {
	interface XRPCQueries {
		'tools.atmo.api.getGithubProfile': mainSchema;
	}
}
