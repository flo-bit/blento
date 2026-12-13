export type StickerRendition = {
	cid: string;
	mimeType: 'image/png' | 'image/webp';
	width?: number;
	height?: number;
};
export type StickerSelection = {
	uri: string;
	cid: string;
	name: string;
	alt: string;
	sticker?: StickerRendition;
	inline?: StickerRendition;
	rendition: StickerRendition;
};
export type StickerOption = Omit<StickerSelection, 'rendition'> & {
	previewUrl: string;
};
export type StickerQuery = {
	source: 'saved' | 'created' | 'explore';
	query: string;
	cursor?: string;
	signal: AbortSignal;
};
export type StickerProvider = (request: StickerQuery) => Promise<{
	items: readonly StickerOption[];
	cursor?: string;
}>;
export type StickerPickerProps = {
	provider?: StickerProvider;
	onselect: (selection: StickerSelection) => void;
	onupload?: () => void;
	sources?: readonly StickerQuery['source'][];
};
