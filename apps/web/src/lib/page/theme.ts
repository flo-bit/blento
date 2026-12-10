/** Theme helpers of the renderer. */
import { accentNames, nodeColorVars, paletteName } from '@atmo-dev/kit/page-theme';

const ACCENTS = new Set<string>(accentNames);

/**
 * A node's own colour. An accent palette name stays a class name (Kit's theme has one per accent);
 * any other colour becomes inline ramp variables.
 */
export function nodeColor(color: unknown): { name?: string; style?: string } {
	const name = paletteName((color as { name?: unknown } | null | undefined)?.name);
	if (name && ACCENTS.has(name)) return { name };
	const vars = Object.entries(nodeColorVars(color as never));
	return vars.length ? { style: vars.map(([key, value]) => `${key}:${value};`).join('') } : {};
}
