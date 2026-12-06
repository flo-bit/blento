import type {} from '@atcute/lexicons';
import * as v from '@atcute/lexicons/validations';

const _didServiceSchema = /*#__PURE__*/ v.object({
	$type: /*#__PURE__*/ v.optional(/*#__PURE__*/ v.literal('page.atmo.source.atproto#didService')),
	did: /*#__PURE__*/ v.didString(),
	/**
	 * Service id in the DID document, for example `#bsky_appview`.
	 * @maxLength 128
	 */
	id: /*#__PURE__*/ v.constrain(/*#__PURE__*/ v.string(), [/*#__PURE__*/ v.stringLength(0, 128)])
});
const _endpointSchema = /*#__PURE__*/ v.object({
	$type: /*#__PURE__*/ v.optional(/*#__PURE__*/ v.literal('page.atmo.source.atproto#endpoint')),
	/**
	 * HTTPS origin of the service.
	 */
	uri: /*#__PURE__*/ v.genericUriString()
});
const _pdsSchema = /*#__PURE__*/ v.object({
	$type: /*#__PURE__*/ v.optional(/*#__PURE__*/ v.literal('page.atmo.source.atproto#pds')),
	/**
	 * Absent: the repository that holds the page.
	 */
	repo: /*#__PURE__*/ v.optional(/*#__PURE__*/ v.didString())
});
const _querySchema = /*#__PURE__*/ v.object({
	$type: /*#__PURE__*/ v.optional(/*#__PURE__*/ v.literal('page.atmo.source.atproto#query')),
	method: /*#__PURE__*/ v.nsidString(),
	/**
	 * Literal parameter values. A value of the form `{ $type: 'page.atmo.source.context#…' }` is replaced as a whole before the call.
	 */
	params: /*#__PURE__*/ v.optional(/*#__PURE__*/ v.unknown()),
	get target() {
		return /*#__PURE__*/ v.variant([didServiceSchema, endpointSchema, pdsSchema]);
	}
});
const _repoRecordsSchema = /*#__PURE__*/ v.object({
	$type: /*#__PURE__*/ v.optional(/*#__PURE__*/ v.literal('page.atmo.source.atproto#repoRecords')),
	collection: /*#__PURE__*/ v.nsidString(),
	/**
	 * Total number of records wanted; the resolver follows cursors. Default 50.
	 * @minimum 1
	 */
	limit: /*#__PURE__*/ v.optional(
		/*#__PURE__*/ v.constrain(/*#__PURE__*/ v.integer(), [/*#__PURE__*/ v.integerRange(1)])
	),
	/**
	 * Default `rkeyDesc`.
	 * @maxLength 32
	 */
	order: /*#__PURE__*/ v.optional(
		/*#__PURE__*/ v.constrain(/*#__PURE__*/ v.string<'rkeyAsc' | 'rkeyDesc' | (string & {})>(), [
			/*#__PURE__*/ v.stringLength(0, 32)
		])
	),
	/**
	 * Absent: the repository that holds the page.
	 */
	repo: /*#__PURE__*/ v.optional(/*#__PURE__*/ v.didString())
});
type didService$schematype = typeof _didServiceSchema;
type endpoint$schematype = typeof _endpointSchema;
type pds$schematype = typeof _pdsSchema;
type query$schematype = typeof _querySchema;
type repoRecords$schematype = typeof _repoRecordsSchema;

export interface didServiceSchema extends didService$schematype {}

export interface endpointSchema extends endpoint$schematype {}

export interface pdsSchema extends pds$schematype {}

export interface querySchema extends query$schematype {}

export interface repoRecordsSchema extends repoRecords$schematype {}
export const didServiceSchema = _didServiceSchema as didServiceSchema;
export const endpointSchema = _endpointSchema as endpointSchema;
export const pdsSchema = _pdsSchema as pdsSchema;
export const querySchema = _querySchema as querySchema;
export const repoRecordsSchema = _repoRecordsSchema as repoRecordsSchema;

export interface DidService extends v.InferInput<typeof didServiceSchema> {}

export interface Endpoint extends v.InferInput<typeof endpointSchema> {}

export interface Pds extends v.InferInput<typeof pdsSchema> {}

export interface Query extends v.InferInput<typeof querySchema> {}

export interface RepoRecords extends v.InferInput<typeof repoRecordsSchema> {}
