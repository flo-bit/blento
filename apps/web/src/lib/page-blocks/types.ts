import type { PageNode } from '@atmo-dev/kit/page';
import type { BlockKind, BlockOptions } from '#lib/page/blocks.ts';
import type { Leaf } from '#lib/page/types.ts';
import type { EditorState } from '#lib/page-editor/editor.svelte.ts';
import type { Cell } from '#lib/page-editor/document.ts';

export interface ViewProps {
	kind: BlockKind;
	id: string;
	options: BlockOptions;
	items: Leaf[];
	isMobile: boolean;
}
export interface SplitControls {
	stacked: (id: string) => boolean;
	change: (section: PageNode, side: import('#lib/page/split.ts').SplitSide) => void;
}
export interface SettingsProps {
	split?: SplitControls;
	kind: BlockKind;
	ed: EditorState;
	section: PageNode;
	options: BlockOptions;
	touch: boolean;
}
export interface EditorProps extends SettingsProps {
	leaves: Map<string, Leaf | null>;
	onslot: (
		section: PageNode,
		cell: Cell | { index: number },
		quick?: 'text' | 'image' | 'link' | 'grain-gallery'
	) => void;
	onkey: (event: KeyboardEvent, node: PageNode) => boolean;
}
