import type {} from '@atcute/lexicons';
import * as v from '@atcute/lexicons/validations';
import type {} from '@atcute/lexicons/ambient';
import * as ToolsAtmoApiDefs from './defs.js';

const _mainSchema = /*#__PURE__*/ v.query('tools.atmo.api.getListenbrainzNowPlaying', {
	params: /*#__PURE__*/ v.object({
		/**
		 * A ListenBrainz (MusicBrainz) username.
		 * @maxLength 64
		 */
		user: /*#__PURE__*/ v.constrain(/*#__PURE__*/ v.string(), [/*#__PURE__*/ v.stringLength(0, 64)])
	}),
	output: {
		type: 'lex',
		schema: /*#__PURE__*/ v.object({
			/**
			 * Absent when nothing is playing.
			 */
			get listen() {
				return /*#__PURE__*/ v.optional(ToolsAtmoApiDefs.listenbrainzListenViewSchema);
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
		'tools.atmo.api.getListenbrainzNowPlaying': mainSchema;
	}
}
