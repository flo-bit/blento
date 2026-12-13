import type { Component } from 'svelte';
import type { EditorProps, SettingsProps } from './types.ts';
import { blocks, isBlock } from '#lib/page/blocks.ts';

// The read-only renderer doesn't import this module. Only offer finished families.
const editors = import.meta.glob<Component<EditorProps, { editText?(id: string): void }>>(
	'./*/Editor.svelte',
	{ eager: true, import: 'default' }
);
const settings = import.meta.glob<Component<SettingsProps>>('./*/Settings.svelte', {
	eager: true,
	import: 'default'
});
export const blockEditor = (kind: unknown) =>
	isBlock(kind) ? editors[`./${blocks[kind].family}/Editor.svelte`] : undefined;
export const blockSettings = (kind: unknown) =>
	isBlock(kind) ? settings[`./${blocks[kind].family}/Settings.svelte`] : undefined;
