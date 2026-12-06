/**
 * Validation for `page.atmo.site` and `page.atmo.page` records. Runs in Node and in the browser.
 *
 * 1. Lexicon validation with the schemas generated from `lexicons/` (atcute).
 * 2. The same for every known `app.blento.content.*` value, which the open content union lets
 *    through unchecked.
 * 3. The rules a Lexicon cannot express: unique node ids, leaf/container shape, path grammar.
 */
import * as v from '@atcute/lexicons/validations';
import * as lexicons from './lexicons/index.js';
import { extensions, extensionType, type ExtensionName } from './extensions.ts';
import type { Node } from './types.ts';

export interface Issue {
	path: string;
	message: string;
}

const recordSchemas: Record<string, v.BaseSchema> = {
	'page.atmo.site': lexicons.PageAtmoSite.mainSchema,
	'page.atmo.page': lexicons.PageAtmoPage.mainSchema
};

/** `$type` → schema for the Blento-only content types (`app.blento.content.*`). */
const extensionSchemas: Record<string, v.BaseSchema> = {};
for (const name of Object.keys(extensions) as ExtensionName[]) {
	const exportName = `AppBlentoContent${name[0].toUpperCase()}${name.slice(1)}`;
	const module = (lexicons as Record<string, { mainSchema?: v.BaseSchema }>)[exportName];
	if (module?.mainSchema) extensionSchemas[extensionType(name)] = module.mainSchema;
}

/** Whether this package ships a definition for an `app.blento.content.*` type. */
export function isKnownExtension(type: unknown): boolean {
	return typeof type === 'string' && type in extensionSchemas;
}

function lexiconIssues(schema: v.BaseSchema, value: unknown, prefix: string): Issue[] {
	const result = v.safeParse(schema, value);
	if (result.ok) return [];
	return result.issues.map((issue) => ({
		path: [prefix, ...issue.path].filter((part) => part !== '').join('.'),
		message: `${issue.code}: ${result.message}`
	}));
}

const PATH = /^\/$|^(\/(:[A-Za-z][A-Za-z0-9]*|[A-Za-z0-9._~-]+))+$/;

/** A page path: leading `/`, no trailing slash, `:name` segments are parameters. */
export function isValidPath(path: string): boolean {
	return PATH.test(path);
}

function walk(nodes: Node[], path: string, visit: (node: Node, path: string) => void): void {
	nodes.forEach((node, index) => {
		const here = `${path}.${index}`;
		visit(node, here);
		if (Array.isArray(node.children)) walk(node.children, `${here}.children`, visit);
	});
}

function semanticIssues(page: { path?: string; sections?: Node[] }): Issue[] {
	const issues: Issue[] = [];
	if (page.path !== undefined && !isValidPath(page.path)) {
		issues.push({ path: 'path', message: `invalid path ${JSON.stringify(page.path)}` });
	}
	const seen = new Set<string>();
	walk(page.sections ?? [], 'sections', (node, path) => {
		if (seen.has(node.id)) issues.push({ path, message: `duplicate node id ${node.id}` });
		seen.add(node.id);
		if (node.kind === 'leaf') {
			if (!node.content) issues.push({ path, message: 'a leaf needs content' });
			if (node.layout || node.children?.length || node.generatedChildren) {
				issues.push({ path, message: 'a leaf has no layout or children' });
			}
		}
		if (node.kind === 'container' && !node.layout) {
			issues.push({ path, message: 'a container needs a layout' });
		}
		const content = node.content as
			{ $type?: string; uri?: unknown; context?: unknown } | undefined;
		if (content?.$type === 'page.atmo.content#recordRef') {
			if ((content.uri === undefined) === (content.context === undefined)) {
				issues.push({ path, message: 'recordRef needs exactly one of uri and context' });
			}
		}
		// Open unions accept any `$type`; check the ones this package defines.
		if (content?.$type && extensionSchemas[content.$type]) {
			issues.push(...lexiconIssues(extensionSchemas[content.$type], content, `${path}.content`));
		}
		const names = (node.inputs ?? []).map((input) => input.name);
		if (new Set(names).size !== names.length) {
			issues.push({ path, message: 'input names must be unique within a node' });
		}
		if (node.generatedChildren && !names.includes(node.generatedChildren.input)) {
			issues.push({ path, message: `generatedChildren.input names no input of this node` });
		}
	});
	return issues;
}

/** Validates one `page.atmo.site` or `page.atmo.page` record value. Empty array: valid. */
export function validateRecord(value: unknown): Issue[] {
	const type = (value as { $type?: unknown } | null)?.$type;
	const schema = typeof type === 'string' ? recordSchemas[type] : undefined;
	if (!schema) return [{ path: '$type', message: `not a page.atmo record: ${String(type)}` }];
	const issues = lexiconIssues(schema, value, '');
	if (issues.length === 0 && type === 'page.atmo.page') {
		issues.push(...semanticIssues(value as { path?: string; sections?: Node[] }));
	}
	return issues;
}

/**
 * Budget for one page record. The reference PDS accepts JSON bodies up to 1,000,000 bytes on
 * `putRecord`, `createRecord` and `applyWrites`; other hosts may accept less. The largest page in
 * the November 2026 snapshot is 180 kB with 673 nodes, the 99th percentile 32 kB. Editors warn
 * above this budget instead of failing at save time.
 */
export const PAGE_BUDGET = { bytes: 500_000, nodes: 1_000 } as const;

/** Whether a page record stays inside `PAGE_BUDGET`. */
export function withinBudget(page: { sections?: Node[] }): boolean {
	return recordBytes(page) <= PAGE_BUDGET.bytes && countNodes(page) <= PAGE_BUDGET.nodes;
}

/** Size of a record as the PDS receives it: UTF-8 bytes of its JSON. */
export function recordBytes(value: unknown): number {
	return new TextEncoder().encode(JSON.stringify(value)).length;
}

/** Number of nodes in a page, at any depth. */
export function countNodes(page: { sections?: Node[] }): number {
	let count = 0;
	walk(page.sections ?? [], '', () => count++);
	return count;
}
