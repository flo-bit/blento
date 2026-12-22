import type { PageNode } from '@atmo-dev/kit/page';

// Only explicit article picks are previews. Unmarked Standard.site item pages still
// render their document, and ordinary links still use the normal destination editor.
export type ArticleStyle = {
	version: 1;
	customTitle?: boolean;
	customDescription?: boolean;
	customImage?: boolean;
};
export function articleStyle(node: PageNode) {
	const article = (node.style as { article?: ArticleStyle } | undefined)?.article;
	if (article?.version !== 1) return;
	const content = node.content;
	if (
		content?.$type === 'page.atmo.content#link' ||
		(content?.$type === 'page.atmo.content#recordRef' &&
			!content.context &&
			typeof content.uri === 'string' &&
			content.uri.includes('/site.standard.document/') &&
			typeof node.fallback?.uri === 'string')
	)
		return article;
}

export function articlePreview(node: PageNode) {
	return node.content?.$type === 'page.atmo.content#link' ? node.content : node.fallback;
}
