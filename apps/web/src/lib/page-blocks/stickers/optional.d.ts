// Remove this bridge when the installed Kit release includes the stickers export.
declare module '@atmo-dev/kit/stickers' {
	export const StickerPicker:
		| import('svelte').Component<{
				provider?: import('./records.ts').Provider;
				onselect: (selection: import('./records.ts').Pin) => void;
				onupload: () => void;
				sources: readonly ('created' | 'saved')[];
		  }>
		| undefined;
}
