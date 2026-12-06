<script lang="ts">
	import { browser } from '$app/env';
	import { THEME_SCRIPT } from '#lib/helpers/csp.ts';

	const escapeAttr = (v: string) =>
		v.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

	let {
		accentColor = 'pink',
		baseColor = 'stone',
		tokens = {}

		/** Page-level design tokens, applied as `--blento-<key>` CSS vars on <html>. e.g.
		 * { 'radius-card': '2rem' }. Empty = every token uses its default (identical to today). */
	}: {
		accentColor?: string;
		baseColor?: string;
		tokens?: Record<string, string>;
	} = $props();

	const allAccentColors = [
		'red',
		'orange',
		'amber',
		'yellow',
		'lime',
		'green',
		'emerald',
		'teal',
		'cyan',
		'sky',
		'blue',
		'indigo',
		'violet',
		'purple',
		'fuchsia',
		'pink',
		'rose'
	];
	const allBaseColors = ['gray', 'stone', 'zinc', 'neutral', 'slate'];

	// SSR: inline script for initial page load (no FOUC) — set color classes + token vars before paint.
	// The script body is constant so the CSP can allow it by hash; the values travel in an attribute.
	// setProperty contains each value, so a token value can't break out of its declaration.
	let script = $derived(
		`<script data-theme="${escapeAttr(JSON.stringify({ a: accentColor, b: baseColor, t: tokens }))}">` +
			THEME_SCRIPT +
			'</' +
			'script>'
	);

	// Client: reactive effect for client-side navigations
	$effect(() => {
		if (!browser) return;
		const el = document.documentElement;
		el.classList.remove(...allAccentColors, ...allBaseColors);
		el.classList.add(accentColor, baseColor);
		for (const [k, v] of Object.entries(tokens)) el.style.setProperty(`--blento-${k}`, v);
	});
</script>

<svelte:head>
	{@html script}
</svelte:head>
