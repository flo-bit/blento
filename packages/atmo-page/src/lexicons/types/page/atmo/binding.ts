import type {} from '@atcute/lexicons';
import * as v from '@atcute/lexicons/validations';

const _documentsSchema = /*#__PURE__*/ v.object({
	$type: /*#__PURE__*/ v.optional(/*#__PURE__*/ v.literal('page.atmo.binding#documents')),
	/**
	 * Only documents whose `site` is this publication.
	 */
	publication: /*#__PURE__*/ v.optional(/*#__PURE__*/ v.resourceUriString())
});
const _recordsSchema = /*#__PURE__*/ v.object({
	$type: /*#__PURE__*/ v.optional(/*#__PURE__*/ v.literal('page.atmo.binding#records'))
});
type documents$schematype = typeof _documentsSchema;
type records$schematype = typeof _recordsSchema;

export interface documentsSchema extends documents$schematype {}

export interface recordsSchema extends records$schematype {}
export const documentsSchema = _documentsSchema as documentsSchema;
export const recordsSchema = _recordsSchema as recordsSchema;

export interface Documents extends v.InferInput<typeof documentsSchema> {}

export interface Records extends v.InferInput<typeof recordsSchema> {}
