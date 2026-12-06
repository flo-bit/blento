import type {} from '@atcute/lexicons';
import * as v from '@atcute/lexicons/validations';
import * as PageAtmoBinding from './binding.js';
import * as PageAtmoCard from './card.js';
import * as PageAtmoContent from './content.js';
import * as PageAtmoLayout from './layout.js';
import * as PageAtmoPlacement from './placement.js';
import * as PageAtmoPresentation from './presentation.js';
import * as PageAtmoSource from './source.js';
import * as PageAtmoTheme from './theme.js';

const _aspectRatioSchema = /*#__PURE__*/ v.object({
	$type: /*#__PURE__*/ v.optional(/*#__PURE__*/ v.literal('page.atmo.defs#aspectRatio')),
	/**
	 * @minimum 1
	 */
	height: /*#__PURE__*/ v.constrain(/*#__PURE__*/ v.integer(), [/*#__PURE__*/ v.integerRange(1)]),
	/**
	 * @minimum 1
	 */
	width: /*#__PURE__*/ v.constrain(/*#__PURE__*/ v.integer(), [/*#__PURE__*/ v.integerRange(1)])
});
const _fallbackSchema = /*#__PURE__*/ v.object({
	$type: /*#__PURE__*/ v.optional(/*#__PURE__*/ v.literal('page.atmo.defs#fallback')),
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
	get image() {
		return /*#__PURE__*/ v.optional(imageSchema);
	},
	/**
	 * @maxLength 3000
	 * @maxGraphemes 300
	 */
	title: /*#__PURE__*/ v.constrain(/*#__PURE__*/ v.string(), [
		/*#__PURE__*/ v.stringLength(0, 3000),
		/*#__PURE__*/ v.stringGraphemes(0, 300)
	]),
	/**
	 * Safe link schemes, for every link-like URI in this format (`fallback.uri`, `navItem.uri`, `content#link.uri`, `content#embed.uri`): renderers navigate only to `https:`, `http:`, `mailto:`, `tel:` and `data:text/vcard` (a contact card, offered as a download), plus `page.atmo.page` AT URIs where a field allows them. Any other scheme is shown as plain text, never as a link, frame or image source.
	 */
	uri: /*#__PURE__*/ v.optional(/*#__PURE__*/ v.genericUriString())
});
const _freshnessSchema = /*#__PURE__*/ v.object({
	$type: /*#__PURE__*/ v.optional(/*#__PURE__*/ v.literal('page.atmo.defs#freshness')),
	/**
	 * Seconds after which a refresh should be attempted.
	 * @minimum 0
	 * @maximum 86400
	 */
	maxAge: /*#__PURE__*/ v.optional(
		/*#__PURE__*/ v.constrain(/*#__PURE__*/ v.integer(), [/*#__PURE__*/ v.integerRange(0, 86400)])
	)
});
const _generatedChildrenSchema = /*#__PURE__*/ v.object({
	$type: /*#__PURE__*/ v.optional(/*#__PURE__*/ v.literal('page.atmo.defs#generatedChildren')),
	/**
	 * Unknown types: no children are generated.
	 */
	get binding() {
		return /*#__PURE__*/ v.variant([
			PageAtmoBinding.documentsSchema,
			PageAtmoBinding.itemsSchema,
			PageAtmoBinding.recordsSchema
		]);
	},
	/**
	 * Name of one of this node's inputs.
	 * @maxLength 64
	 */
	input: /*#__PURE__*/ v.constrain(/*#__PURE__*/ v.string(), [/*#__PURE__*/ v.stringLength(0, 64)]),
	/**
	 * @minimum 1
	 * @maximum 1000
	 */
	maxItems: /*#__PURE__*/ v.optional(
		/*#__PURE__*/ v.constrain(/*#__PURE__*/ v.integer(), [/*#__PURE__*/ v.integerRange(1, 1000)])
	)
});
const _imageSchema = /*#__PURE__*/ v.object({
	$type: /*#__PURE__*/ v.optional(/*#__PURE__*/ v.literal('page.atmo.defs#image')),
	/**
	 * Alternative text. An empty string marks a decorative image; absent means none was provided.
	 * @maxLength 10000
	 * @maxGraphemes 1000
	 */
	alt: /*#__PURE__*/ v.optional(
		/*#__PURE__*/ v.constrain(/*#__PURE__*/ v.string(), [
			/*#__PURE__*/ v.stringLength(0, 10000),
			/*#__PURE__*/ v.stringGraphemes(0, 1000)
		])
	),
	get aspectRatio() {
		return /*#__PURE__*/ v.optional(aspectRatioSchema);
	},
	/**
	 * @accept image/*
	 * @maxSize 10000000
	 */
	image: /*#__PURE__*/ v.constrain(/*#__PURE__*/ v.blob(), [
		/*#__PURE__*/ v.blobSize(10000000),
		/*#__PURE__*/ v.blobAccept(['image/*'])
	])
});
const _inputSchema = /*#__PURE__*/ v.object({
	$type: /*#__PURE__*/ v.optional(/*#__PURE__*/ v.literal('page.atmo.defs#input')),
	get freshness() {
		return /*#__PURE__*/ v.optional(freshnessSchema);
	},
	/**
	 * Lower camel case. `main` by convention for a single input.
	 * @minLength 1
	 * @maxLength 64
	 */
	name: /*#__PURE__*/ v.constrain(/*#__PURE__*/ v.string(), [/*#__PURE__*/ v.stringLength(1, 64)]),
	/**
	 * Unknown types: the input is unavailable; the node's static content still renders.
	 */
	get source() {
		return /*#__PURE__*/ v.variant([PageAtmoSource.querySchema, PageAtmoSource.repoRecordsSchema]);
	}
});
const _navItemSchema = /*#__PURE__*/ v.object({
	$type: /*#__PURE__*/ v.optional(/*#__PURE__*/ v.literal('page.atmo.defs#navItem')),
	/**
	 * @maxLength 640
	 * @maxGraphemes 64
	 */
	label: /*#__PURE__*/ v.constrain(/*#__PURE__*/ v.string(), [
		/*#__PURE__*/ v.stringLength(0, 640),
		/*#__PURE__*/ v.stringGraphemes(0, 64)
	]),
	/**
	 * A `page.atmo.page` AT URI resolves to that page's path; any other URI is an external link. Renderers navigate only to safe link schemes (`https:`, `http:`, `mailto:`, `tel:`, `data:text/vcard`; see `page.atmo.defs#fallback`).
	 */
	uri: /*#__PURE__*/ v.genericUriString()
});
const _nodeSchema = /*#__PURE__*/ v.object({
	$type: /*#__PURE__*/ v.optional(/*#__PURE__*/ v.literal('page.atmo.defs#node')),
	get children() {
		return /*#__PURE__*/ v.optional(/*#__PURE__*/ v.array(nodeSchema));
	},
	/**
	 * Unknown types: show `fallback` if present, otherwise the node may be omitted (its children still render).
	 */
	get content() {
		return /*#__PURE__*/ v.optional(
			/*#__PURE__*/ v.variant([
				PageAtmoCard.clockSchema,
				PageAtmoCard.collectionsSchema,
				PageAtmoCard.countdownSchema,
				PageAtmoCard.videoSchema,
				PageAtmoContent.embedSchema,
				PageAtmoContent.imageSchema,
				PageAtmoContent.linkSchema,
				PageAtmoContent.locationSchema,
				PageAtmoContent.profileSchema,
				PageAtmoContent.recordRefSchema,
				PageAtmoContent.textSchema,
				PageAtmoContent.tileSchema,
				PageAtmoContent.viewSchema
			])
		);
	},
	get fallback() {
		return /*#__PURE__*/ v.optional(fallbackSchema);
	},
	get generatedChildren() {
		return /*#__PURE__*/ v.optional(generatedChildrenSchema);
	},
	/**
	 * Stable id, unique within the page. Used for selection, deep links and overrides.
	 * @minLength 1
	 * @maxLength 64
	 */
	id: /*#__PURE__*/ v.constrain(/*#__PURE__*/ v.string(), [/*#__PURE__*/ v.stringLength(1, 64)]),
	/**
	 * Named, independent data inputs resolved before rendering. Names are unique within the node.
	 * @maxLength 8
	 */
	get inputs() {
		return /*#__PURE__*/ v.optional(
			/*#__PURE__*/ v.constrain(/*#__PURE__*/ v.array(inputSchema), [
				/*#__PURE__*/ v.arrayLength(0, 8)
			])
		);
	},
	/**
	 * Unknown values: treat as `container` if the node has children, otherwise as `leaf`.
	 * @maxLength 32
	 */
	kind: /*#__PURE__*/ v.constrain(/*#__PURE__*/ v.string<'container' | 'leaf' | (string & {})>(), [
		/*#__PURE__*/ v.stringLength(0, 32)
	]),
	/**
	 * Optional short caption shown with the node, whatever its content (a card label). For a container: its heading.
	 * @maxLength 3000
	 * @maxGraphemes 300
	 */
	label: /*#__PURE__*/ v.optional(
		/*#__PURE__*/ v.constrain(/*#__PURE__*/ v.string(), [
			/*#__PURE__*/ v.stringLength(0, 3000),
			/*#__PURE__*/ v.stringGraphemes(0, 300)
		])
	),
	/**
	 * How a container arranges its children. Unknown types: a vertical flow in array order.
	 */
	get layout() {
		return /*#__PURE__*/ v.optional(
			/*#__PURE__*/ v.variant([PageAtmoLayout.flowSchema, PageAtmoLayout.gridSchema])
		);
	},
	/**
	 * Where the parent's layout puts this node. Unknown types: ignored, the parent places the node in array order.
	 */
	get placement() {
		return /*#__PURE__*/ v.optional(/*#__PURE__*/ v.variant([PageAtmoPlacement.gridCellSchema]));
	},
	/**
	 * Optional display intent. Unknown types: ignored, the content renders plainly.
	 */
	get presentation() {
		return /*#__PURE__*/ v.optional(
			/*#__PURE__*/ v.variant([
				PageAtmoPresentation.buttonSchema,
				PageAtmoPresentation.effectSchema,
				PageAtmoPresentation.headingSchema,
				PageAtmoPresentation.iconSchema,
				PageAtmoPresentation.imageSchema,
				PageAtmoPresentation.profileSchema
			])
		);
	},
	/**
	 * Editor hint for a top-level node (the section kind it was created as). Renderers never depend on it.
	 * @maxLength 64
	 */
	preset: /*#__PURE__*/ v.optional(
		/*#__PURE__*/ v.constrain(
			/*#__PURE__*/ v.string<'grid' | 'links' | 'list' | 'profile' | 'text' | (string & {})>(),
			[/*#__PURE__*/ v.stringLength(0, 64)]
		)
	),
	get style() {
		return /*#__PURE__*/ v.optional(nodeStyleSchema);
	}
});
const _nodeStyleSchema = /*#__PURE__*/ v.object({
	$type: /*#__PURE__*/ v.optional(/*#__PURE__*/ v.literal('page.atmo.defs#nodeStyle')),
	/**
	 * Horizontal alignment of the content. Default `start`.
	 * @maxLength 32
	 */
	align: /*#__PURE__*/ v.optional(
		/*#__PURE__*/ v.constrain(
			/*#__PURE__*/ v.string<'center' | 'end' | 'start' | (string & {})>(),
			[/*#__PURE__*/ v.stringLength(0, 32)]
		)
	),
	/**
	 * Optional palette colour used as this node's accent.
	 */
	get color() {
		return /*#__PURE__*/ v.optional(PageAtmoTheme.colorSchema);
	},
	/**
	 * Clockwise rotation in degrees. Default 0.
	 * @minimum -180
	 * @maximum 180
	 */
	rotation: /*#__PURE__*/ v.optional(
		/*#__PURE__*/ v.constrain(/*#__PURE__*/ v.integer(), [/*#__PURE__*/ v.integerRange(-180, 180)])
	),
	/**
	 * Colour role of the node's surface. Default `default`.
	 * @maxLength 32
	 */
	surface: /*#__PURE__*/ v.optional(
		/*#__PURE__*/ v.constrain(
			/*#__PURE__*/ v.string<'accent' | 'base' | 'default' | 'transparent' | (string & {})>(),
			[/*#__PURE__*/ v.stringLength(0, 32)]
		)
	),
	/**
	 * Default `md`.
	 * @maxLength 32
	 */
	textSize: /*#__PURE__*/ v.optional(
		/*#__PURE__*/ v.constrain(
			/*#__PURE__*/ v.string<
				'2xl' | '3xl' | '4xl' | '5xl' | 'lg' | 'md' | 'sm' | 'xl' | (string & {})
			>(),
			[/*#__PURE__*/ v.stringLength(0, 32)]
		)
	),
	/**
	 * Default `top`.
	 * @maxLength 32
	 */
	verticalAlign: /*#__PURE__*/ v.optional(
		/*#__PURE__*/ v.constrain(
			/*#__PURE__*/ v.string<'bottom' | 'center' | 'top' | (string & {})>(),
			[/*#__PURE__*/ v.stringLength(0, 32)]
		)
	),
	/**
	 * Width of a top-level node within the page. Default `normal`.
	 * @maxLength 32
	 */
	width: /*#__PURE__*/ v.optional(
		/*#__PURE__*/ v.constrain(
			/*#__PURE__*/ v.string<'full' | 'narrow' | 'normal' | (string & {})>(),
			[/*#__PURE__*/ v.stringLength(0, 32)]
		)
	)
});
type aspectRatio$schematype = typeof _aspectRatioSchema;
type fallback$schematype = typeof _fallbackSchema;
type freshness$schematype = typeof _freshnessSchema;
type generatedChildren$schematype = typeof _generatedChildrenSchema;
type image$schematype = typeof _imageSchema;
type input$schematype = typeof _inputSchema;
type navItem$schematype = typeof _navItemSchema;
type node$schematype = typeof _nodeSchema;
type nodeStyle$schematype = typeof _nodeStyleSchema;

export interface aspectRatioSchema extends aspectRatio$schematype {}

export interface fallbackSchema extends fallback$schematype {}

export interface freshnessSchema extends freshness$schematype {}

export interface generatedChildrenSchema extends generatedChildren$schematype {}

export interface imageSchema extends image$schematype {}

export interface inputSchema extends input$schematype {}

export interface navItemSchema extends navItem$schematype {}

export interface nodeSchema extends node$schematype {}

export interface nodeStyleSchema extends nodeStyle$schematype {}
export const aspectRatioSchema = _aspectRatioSchema as aspectRatioSchema;
export const fallbackSchema = _fallbackSchema as fallbackSchema;
export const freshnessSchema = _freshnessSchema as freshnessSchema;
export const generatedChildrenSchema = _generatedChildrenSchema as generatedChildrenSchema;
export const imageSchema = _imageSchema as imageSchema;
export const inputSchema = _inputSchema as inputSchema;
export const navItemSchema = _navItemSchema as navItemSchema;
export const nodeSchema = _nodeSchema as nodeSchema;
export const nodeStyleSchema = _nodeStyleSchema as nodeStyleSchema;

export interface AspectRatio extends v.InferInput<typeof aspectRatioSchema> {}

export interface Fallback extends v.InferInput<typeof fallbackSchema> {}

export interface Freshness extends v.InferInput<typeof freshnessSchema> {}

export interface GeneratedChildren extends v.InferInput<typeof generatedChildrenSchema> {}

export interface Image extends v.InferInput<typeof imageSchema> {}

export interface Input extends v.InferInput<typeof inputSchema> {}

export interface NavItem extends v.InferInput<typeof navItemSchema> {}

export interface Node extends v.InferInput<typeof nodeSchema> {}

export interface NodeStyle extends v.InferInput<typeof nodeStyleSchema> {}
