import type { PageNode } from '@atmo-dev/kit/page';
import type { CardSettings, PageTask } from '@atmo-dev/kit/page-editor/core';
import { articlePreview, articleStyle, type ArticleStyle } from '../page/article.ts';
import { withLook } from '../page/look.ts';
import { documentUri, publicArticleUrl } from './article-input.ts';
import type { ArticleLink } from './article-lookup.ts';
import type { EditorState } from './editor.svelte.ts';
import { elementOf } from './registry.ts';

export function articleSettings(item: ArticleLink) {
	const url = publicArticleUrl(item.href);
	if (!url) return;
	return {
		article: true,
		href: url.href,
		title: item.title || url.hostname,
		description: item.description?.slice(0, 300),
		image:
			item.image && publicArticleUrl(item.image)?.protocol === 'https:' ? item.image : undefined,
		document: item.document && documentUri(item.document) ? item.document : undefined
	};
}

/** A static link preview, or the same preview as a native record's portable fallback. */
export function articleCard(
	node: PageNode,
	tasks: PageTask[],
	document: unknown,
	style?: ArticleStyle
) {
	const content = node.content;
	if (content?.$type !== 'page.atmo.content#link') return { node, tasks };
	if (!style) node = withLook(node, 'link', 'editorial');
	const next = { ...node, style: { ...node.style, article: style ?? { version: 1 } } } as PageNode;
	if (typeof document === 'string' && documentUri(document)) {
		const { title, uri, description, image } = content;
		next.content = { $type: 'page.atmo.content#recordRef', uri: document };
		next.fallback = {
			uri,
			title: title || new URL(uri).hostname,
			...(description && { description }),
			...(image && { image })
		};
		tasks = tasks.map((t) =>
			t.kind === 'uploadImage' && t.field === 'content.image'
				? { ...t, field: 'fallback.image' }
				: t
		);
	}
	return { node: next, tasks };
}

export function readArticle(node: PageNode, tasks: PageTask[]) {
	const value = articlePreview(node)!;
	const field =
		node.content?.$type === 'page.atmo.content#recordRef' ? 'fallback.image' : 'content.image';
	const image = tasks.find(
		(t) => t.kind === 'uploadImage' && t.node === node.id && t.field === field
	);
	return {
		title: value.title,
		href: value.uri,
		domain: value.uri && publicArticleUrl(value.uri)?.hostname,
		description: value.description,
		image: value.image?.image ?? (image?.kind === 'uploadImage' ? image.url : undefined)
	};
}

/** Rebuild only the source and preview in one history step. Keep layout, look and
 * manual overrides, but don't carry automatic metadata across different articles. */
export function editArticle(ed: EditorState, node: PageNode, settings: CardSettings) {
	const style = articleStyle(node);
	if (!style || ed.preview || ed.find(node.id)?.node !== node)
		return 'This article changed. Choose it again.';
	const old = readArticle(node, ed.pageTasks);
	const replace = settings.article === true;
	const data = { ...settings };
	const flags = { ...style };
	for (const [field, flag] of [
		['title', 'customTitle'],
		['description', 'customDescription'],
		['image', 'customImage']
	] as const) {
		if (replace && flags[flag]) data[field] = old[field];
		if (!replace && data[field] !== old[field]) flags[flag] = true;
	}
	if (typeof data.href !== 'string' || !publicArticleUrl(data.href))
		return 'Enter a public article link.';
	const patch = elementOf('link')!.type.write(data, {
		node: node.id,
		did: ed.did,
		page: ed.page.key ?? ed.open
	});
	if ('error' in patch) return patch.error;
	if (patch.content?.$type !== 'page.atmo.content#link') return 'Could not change the article.';
	const document = replace
		? settings.document
		: node.content?.$type === 'page.atmo.content#recordRef'
			? node.content.uri
			: undefined;
	const next = { ...node, content: patch.content };
	delete next.fallback;
	const updated = articleCard(next, patch.tasks ?? [], document, flags);
	const result = ed.core.run('replaceNode', { page: ed.open, ...updated });
	return 'error' in result ? result.error.message : undefined;
}
