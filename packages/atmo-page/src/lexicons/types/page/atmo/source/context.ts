import type {} from '@atcute/lexicons';
import * as v from '@atcute/lexicons/validations';

const _documentFilterSchema = /*#__PURE__*/ v.object({
	$type: /*#__PURE__*/ v.optional(
		/*#__PURE__*/ v.literal('page.atmo.source.context#documentFilter')
	),
	publication: /*#__PURE__*/ v.resourceUriString()
});
const _ownerDidSchema = /*#__PURE__*/ v.object({
	$type: /*#__PURE__*/ v.optional(/*#__PURE__*/ v.literal('page.atmo.source.context#ownerDid'))
});
const _routeRecordSchema = /*#__PURE__*/ v.object({
	$type: /*#__PURE__*/ v.optional(/*#__PURE__*/ v.literal('page.atmo.source.context#routeRecord')),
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
type documentFilter$schematype = typeof _documentFilterSchema;
type ownerDid$schematype = typeof _ownerDidSchema;
type routeRecord$schematype = typeof _routeRecordSchema;

export interface documentFilterSchema extends documentFilter$schematype {}

export interface ownerDidSchema extends ownerDid$schematype {}

export interface routeRecordSchema extends routeRecord$schematype {}
export const documentFilterSchema = _documentFilterSchema as documentFilterSchema;
export const ownerDidSchema = _ownerDidSchema as ownerDidSchema;
export const routeRecordSchema = _routeRecordSchema as routeRecordSchema;

export interface DocumentFilter extends v.InferInput<typeof documentFilterSchema> {}

export interface OwnerDid extends v.InferInput<typeof ownerDidSchema> {}

export interface RouteRecord extends v.InferInput<typeof routeRecordSchema> {}
