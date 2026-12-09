import type {} from '@atcute/lexicons';
import * as v from '@atcute/lexicons/validations';
import type {} from '@atcute/lexicons/ambient';
import * as ToolsAtmoApiDefs from './defs.js';

const _mainSchema = /*#__PURE__*/ v.query('tools.atmo.api.getGithubContributors', {
	params: /*#__PURE__*/ v.object({
		/**
		 * From a previous answer: the next page.
		 * @maxLength 8
		 */
		cursor: /*#__PURE__*/ v.optional(
			/*#__PURE__*/ v.constrain(/*#__PURE__*/ v.string(), [/*#__PURE__*/ v.stringLength(0, 8)])
		),
		/**
		 * @minimum 1
		 * @maximum 100
		 * @default 30
		 */
		limit: /*#__PURE__*/ v.optional(
			/*#__PURE__*/ v.constrain(/*#__PURE__*/ v.integer(), [/*#__PURE__*/ v.integerRange(1, 100)]),
			30
		),
		/**
		 * A GitHub user or organisation login, without \@.
		 * @maxLength 39
		 */
		owner: /*#__PURE__*/ v.constrain(/*#__PURE__*/ v.string(), [
			/*#__PURE__*/ v.stringLength(0, 39)
		]),
		/**
		 * The repository name.
		 * @maxLength 100
		 */
		repo: /*#__PURE__*/ v.constrain(/*#__PURE__*/ v.string(), [
			/*#__PURE__*/ v.stringLength(0, 100)
		])
	}),
	output: {
		type: 'lex',
		schema: /*#__PURE__*/ v.object({
			/**
			 * @maxLength 100
			 */
			get contributors() {
				return /*#__PURE__*/ v.constrain(
					/*#__PURE__*/ v.array(ToolsAtmoApiDefs.githubContributorViewSchema),
					[/*#__PURE__*/ v.arrayLength(0, 100)]
				);
			},
			/**
			 * Present when there are more contributors. Pass it back with the same owner, repo and limit.
			 * @maxLength 8
			 */
			cursor: /*#__PURE__*/ v.optional(
				/*#__PURE__*/ v.constrain(/*#__PURE__*/ v.string(), [/*#__PURE__*/ v.stringLength(0, 8)])
			)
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
		'tools.atmo.api.getGithubContributors': mainSchema;
	}
}
