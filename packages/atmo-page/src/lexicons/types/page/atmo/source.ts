import type {} from '@atcute/lexicons';
import * as v from '@atcute/lexicons/validations';

const _didServiceSchema = /*#__PURE__*/ v.object({
	$type: /*#__PURE__*/ v.optional(/*#__PURE__*/ v.literal('page.atmo.source#didService')),
	did: /*#__PURE__*/ v.didString(),
	/**
	 * Service id in the DID document, for example `#bsky_appview`.
	 * @maxLength 128
	 */
	id: /*#__PURE__*/ v.constrain(/*#__PURE__*/ v.string(), [/*#__PURE__*/ v.stringLength(0, 128)])
});
const _documentFilterSchema = /*#__PURE__*/ v.object({
	$type: /*#__PURE__*/ v.optional(/*#__PURE__*/ v.literal('page.atmo.source#documentFilter')),
	publication: /*#__PURE__*/ v.resourceUriString()
});
const _endpointSchema = /*#__PURE__*/ v.object({
	$type: /*#__PURE__*/ v.optional(/*#__PURE__*/ v.literal('page.atmo.source#endpoint')),
	/**
	 * HTTPS origin of the service.
	 */
	uri: /*#__PURE__*/ v.genericUriString()
});
const _latestRecordSchema = /*#__PURE__*/ v.object({
	$type: /*#__PURE__*/ v.optional(/*#__PURE__*/ v.literal('page.atmo.source#latestRecord')),
	collection: /*#__PURE__*/ v.nsidString(),
	/**
	 * Absent: the repository that holds the page.
	 */
	repo: /*#__PURE__*/ v.optional(/*#__PURE__*/ v.didString())
});
const _ownerDidSchema = /*#__PURE__*/ v.object({
	$type: /*#__PURE__*/ v.optional(/*#__PURE__*/ v.literal('page.atmo.source#ownerDid'))
});
const _pdsSchema = /*#__PURE__*/ v.object({
	$type: /*#__PURE__*/ v.optional(/*#__PURE__*/ v.literal('page.atmo.source#pds')),
	/**
	 * Absent: the repository that holds the page.
	 */
	repo: /*#__PURE__*/ v.optional(/*#__PURE__*/ v.didString())
});
const _querySchema = /*#__PURE__*/ v.object({
	$type: /*#__PURE__*/ v.optional(/*#__PURE__*/ v.literal('page.atmo.source#query')),
	method: /*#__PURE__*/ v.nsidString(),
	/**
	 * Literal parameter values. A value of the form `{ $type: 'page.atmo.source#…' }` is replaced as a whole before the call.
	 */
	params: /*#__PURE__*/ v.optional(/*#__PURE__*/ v.unknown()),
	get target() {
		return /*#__PURE__*/ v.variant([didServiceSchema, endpointSchema, pdsSchema]);
	}
});
const _repoRecordsSchema = /*#__PURE__*/ v.object({
	$type: /*#__PURE__*/ v.optional(/*#__PURE__*/ v.literal('page.atmo.source#repoRecords')),
	collection: /*#__PURE__*/ v.nsidString(),
	/**
	 * Total number of records wanted; the resolver follows cursors. Default 50.
	 * @minimum 1
	 * @maximum 100
	 */
	limit: /*#__PURE__*/ v.optional(
		/*#__PURE__*/ v.constrain(/*#__PURE__*/ v.integer(), [/*#__PURE__*/ v.integerRange(1, 100)])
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
const _routeRecordSchema = /*#__PURE__*/ v.object({
	$type: /*#__PURE__*/ v.optional(/*#__PURE__*/ v.literal('page.atmo.source#routeRecord')),
	collection: /*#__PURE__*/ v.nsidString(),
	/**
	 * A record that does not pass is treated as not found. Unknown types: not found.
	 */
	get filter() {
		return /*#__PURE__*/ v.optional(/*#__PURE__*/ v.variant([documentFilterSchema]));
	},
	/**
	 * Name of the path parameter that holds the record key. Default `rkey`.
	 * @maxLength 64
	 */
	param: /*#__PURE__*/ v.optional(
		/*#__PURE__*/ v.constrain(/*#__PURE__*/ v.string(), [/*#__PURE__*/ v.stringLength(0, 64)])
	),
	/**
	 * Absent: the repository that holds the page.
	 */
	repo: /*#__PURE__*/ v.optional(/*#__PURE__*/ v.didString())
});
type didService$schematype = typeof _didServiceSchema;
type documentFilter$schematype = typeof _documentFilterSchema;
type endpoint$schematype = typeof _endpointSchema;
type latestRecord$schematype = typeof _latestRecordSchema;
type ownerDid$schematype = typeof _ownerDidSchema;
type pds$schematype = typeof _pdsSchema;
type query$schematype = typeof _querySchema;
type repoRecords$schematype = typeof _repoRecordsSchema;
type routeRecord$schematype = typeof _routeRecordSchema;

export interface didServiceSchema extends didService$schematype {}

export interface documentFilterSchema extends documentFilter$schematype {}

export interface endpointSchema extends endpoint$schematype {}

export interface latestRecordSchema extends latestRecord$schematype {}

export interface ownerDidSchema extends ownerDid$schematype {}

export interface pdsSchema extends pds$schematype {}

export interface querySchema extends query$schematype {}

export interface repoRecordsSchema extends repoRecords$schematype {}

export interface routeRecordSchema extends routeRecord$schematype {}
export const didServiceSchema = _didServiceSchema as didServiceSchema;
export const documentFilterSchema = _documentFilterSchema as documentFilterSchema;
export const endpointSchema = _endpointSchema as endpointSchema;
export const latestRecordSchema = _latestRecordSchema as latestRecordSchema;
export const ownerDidSchema = _ownerDidSchema as ownerDidSchema;
export const pdsSchema = _pdsSchema as pdsSchema;
export const querySchema = _querySchema as querySchema;
export const repoRecordsSchema = _repoRecordsSchema as repoRecordsSchema;
export const routeRecordSchema = _routeRecordSchema as routeRecordSchema;

export interface DidService extends v.InferInput<typeof didServiceSchema> {}

export interface DocumentFilter extends v.InferInput<typeof documentFilterSchema> {}

export interface Endpoint extends v.InferInput<typeof endpointSchema> {}

export interface LatestRecord extends v.InferInput<typeof latestRecordSchema> {}

export interface OwnerDid extends v.InferInput<typeof ownerDidSchema> {}

export interface Pds extends v.InferInput<typeof pdsSchema> {}

export interface Query extends v.InferInput<typeof querySchema> {}

export interface RepoRecords extends v.InferInput<typeof repoRecordsSchema> {}

export interface RouteRecord extends v.InferInput<typeof routeRecordSchema> {}
