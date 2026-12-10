/**
 * Lint rules of the staged renderer (`src/lib/page/**`, planning/page-editor-v3.md §1.3, §3.2,
 * §3.5). Config in eslint.config.js.
 *
 * - `page/safe-attributes`: no `href={…}`, `src={…}`, `style={…}`, `style:…={…}` or `{@html …}`
 *   unless the value comes straight from one of the helpers that make it safe. Static values and
 *   URLs with a fixed `https://` origin are allowed.
 * - `page/boundary`: relative imports stay inside `src/lib/page/` (it moves to the kit as a whole).
 */
import path from 'node:path';

const SAFE = {
	href: ['safeHref', 'safeLinkHref', 'safeHttpUrl'],
	src: ['safeSrc', 'safeHttpUrl', 'imageSrc', 'frameSrc', 'safeEmbedSrc'],
	style: ['cellStyle', 'cssUrl'],
	html: ['sanitizedHtml', 'sanitize', 'platformSvg']
};

const calleeName = (node) =>
	node?.type === 'CallExpression'
		? node.callee.type === 'Identifier'
			? node.callee.name
			: node.callee.type === 'MemberExpression' && !node.callee.computed
				? node.callee.property.name
				: undefined
		: undefined;

/**
 * True when the expression is a call of one of `names`, or a variable whose initializer is one
 * (`const src = $derived(imageSrc(…))`), looked up in `scope`.
 */
/** Every `return` of a `$derived.by` function is numeric (`Math.*`, `Number()`, arithmetic). */
function derivedByNumeric(fn) {
	if (!fn?.body || fn.body.type !== 'BlockStatement') return numeric(fn?.body);
	const returns = [];
	(function walk(node) {
		if (!node || typeof node !== 'object') return;
		if (node.type === 'ReturnStatement') returns.push(node.argument);
		if (node !== fn.body && /Function/.test(node.type)) return;
		for (const key of Object.keys(node)) {
			if (key === 'parent') continue;
			const child = node[key];
			if (Array.isArray(child)) child.forEach(walk);
			else if (child && typeof child.type === 'string') walk(child);
		}
	})(fn.body);
	return returns.length > 0 && returns.every((value) => numeric(value));
}

/** A variable whose initializer (`$derived(…)` included) is numeric. */
function numericVariable(expression, scope) {
	if (expression?.type !== 'Identifier' || !scope) return false;
	let current = scope;
	while (current) {
		const variable = current.set.get(expression.name);
		if (variable) {
			const init = variable.defs[0]?.node?.init;
			// `$derived.by(() => …)`: a number when every `return` in it is numeric, which the rule
			// does not track; a `Math.*` or `Number()` return is accepted, anything else is not.
			if (
				init?.type === 'CallExpression' &&
				init.callee.type === 'MemberExpression' &&
				init.callee.object.name === '$derived'
			) {
				return derivedByNumeric(init.arguments[0]);
			}
			const value = calleeName(init) === '$derived' ? init.arguments[0] : init;
			return numeric(value) || numericVariable(value, scope);
		}
		current = current.upper;
	}
	return false;
}

function safeCall(expression, names, scope) {
	if (names.includes(calleeName(expression))) return true;
	// A static string, or a choice between safe values.
	if (expression?.type === 'Literal' && typeof expression.value === 'string') return true;
	if (expression?.type === 'ConditionalExpression') {
		return (
			safeCall(expression.consequent, names, scope) && safeCall(expression.alternate, names, scope)
		);
	}
	if (expression?.type !== 'Identifier' || !scope) return false;
	let current = scope;
	while (current) {
		const variable = current.set.get(expression.name);
		if (variable) {
			const init = variable.defs[0]?.node?.init;
			let value = calleeName(init) === '$derived' ? init.arguments[0] : init;
			// `helper(…) ?? null`: the helper's result or nothing.
			if (
				value?.type === 'LogicalExpression' &&
				value.right.type === 'Literal' &&
				value.right.value === null
			)
				value = value.left;
			return !!value && names.includes(calleeName(value));
		}
		current = current.upper;
	}
	return false;
}

/** A value of literal parts and `{…}`s: fine when static, a fixed https origin, or one safe call. */
/** Arithmetic on numbers only (`x * scale - width`): no stored text can reach the value. */
const NUMERIC_OPERATORS = new Set(['-', '*', '/', '%', '**']);
function numeric(expression) {
	if (!expression) return false;
	if (expression.type === 'Literal') return typeof expression.value === 'number';
	if (expression.type === 'UnaryExpression')
		return expression.operator === '-' && numeric(expression.argument);
	if (expression.type === 'BinaryExpression') {
		return NUMERIC_OPERATORS.has(expression.operator) || numeric(expression.left);
	}
	if (expression.type === 'ConditionalExpression') {
		return numeric(expression.consequent) && numeric(expression.alternate);
	}
	if (expression.type === 'CallExpression') {
		const callee = expression.callee;
		return (
			(callee.type === 'Identifier' && callee.name === 'Number') ||
			(callee.type === 'MemberExpression' && callee.object.name === 'Math')
		);
	}
	return false;
}

function safeValue(parts, names, scope, units = false) {
	const dynamic = parts.filter((part) => part.type === 'SvelteMustacheTag');
	if (!dynamic.length) return true;
	// `style:width="{w}px"`: every expression a number, every literal a unit or space.
	if (
		units &&
		parts.every((part) =>
			part.type === 'SvelteLiteral'
				? /^[a-z%\s();:-]*$/i.test(part.value)
				: numeric(part.expression) || numericVariable(part.expression, scope)
		)
	) {
		return true;
	}
	if (parts.length === 1) return safeCall(dynamic[0].expression, names, scope);
	const first = parts[0];
	return first.type === 'SvelteLiteral' && /^https:\/\/[^/{}\s]+\//.test(first.value);
}

const safeAttributes = {
	meta: {
		type: 'problem',
		docs: { description: 'href, src, style and {@html} only through the safe helpers' },
		schema: [],
		messages: {
			attribute:
				'`{{name}}` from stored data must go through {{helpers}} (planning/page-editor-v3.md §3.5).',
			html: '`{@html}` only for sanitised HTML: {{helpers}} (planning/page-editor-v3.md §2.6).'
		}
	},
	create(context) {
		const scopeOf = (node) => context.sourceCode.getScope(node);
		const report = (node, name, kind) =>
			context.report({
				node,
				messageId: kind === 'html' ? 'html' : 'attribute',
				data: { name, helpers: SAFE[kind].map((helper) => `${helper}()`).join(', ') }
			});
		const kindOf = (name) =>
			name === 'href' || name === 'xlink:href'
				? 'href'
				: name === 'src' || name === 'poster' || name === 'srcset'
					? 'src'
					: name === 'style'
						? 'style'
						: undefined;
		return {
			SvelteAttribute(node) {
				const kind = kindOf(node.key.name);
				if (kind && !safeValue(node.value, SAFE[kind], scopeOf(node), kind === 'style'))
					report(node, node.key.name, kind);
			},
			SvelteShorthandAttribute(node) {
				const kind = kindOf(node.key.name);
				if (kind && !safeCall(node.value, SAFE[kind], scopeOf(node))) {
					report(node, node.key.name, kind);
				}
			},
			SvelteStyleDirective(node) {
				if (node.shorthand || !safeValue(node.value, SAFE.style, scopeOf(node), true)) {
					report(node, `style:${node.key.name.name}`, 'style');
				}
			},
			SvelteMustacheTag(node) {
				if (node.kind === 'raw' && !safeCall(node.expression, SAFE.html, scopeOf(node))) {
					report(node, '@html', 'html');
				}
			}
		};
	}
};

const boundary = {
	meta: {
		type: 'problem',
		docs: { description: 'relative imports stay inside src/lib/page' },
		schema: [],
		messages: {
			outside:
				'`{{source}}` is outside src/lib/page; the renderer must not import the app (planning/page-editor-v3.md §1.3).'
		}
	},
	create(context) {
		const file = context.filename;
		const root = file.slice(0, file.indexOf(`${path.sep}lib${path.sep}page${path.sep}`) + 9);
		const check = (node) => {
			const source = node.source?.value;
			if (typeof source !== 'string' || !source.startsWith('.')) return;
			const target = path.resolve(path.dirname(file), source);
			if (!target.startsWith(root + path.sep)) {
				context.report({ node: node.source, messageId: 'outside', data: { source } });
			}
		};
		return {
			ImportDeclaration: check,
			ExportNamedDeclaration: check,
			ExportAllDeclaration: check,
			ImportExpression: check
		};
	}
};

export default {
	meta: { name: 'page' },
	rules: { 'safe-attributes': safeAttributes, boundary }
};
