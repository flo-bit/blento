/** A text section: one `content#text` leaf. Only its text is written; every other field stays. */
import type { AnyNode } from '#lib/page/bridge/item.ts';

type Data = Record<string, unknown>;
const obj = (value: unknown): Data => (value && typeof value === 'object' ? (value as Data) : {});

export const readText = (node: AnyNode): string => String(obj(node.content).text ?? '');

export function writeText(node: AnyNode, text: string): void {
	const content = obj(node.content);
	if (content.text === text) return;
	node.content = { ...content, text };
}

/** Markdown unless stored as plain text; plain text is edited as typed, without formatting. */
export const isMarkdown = (node: AnyNode) => obj(node.content).format === 'markdown';
