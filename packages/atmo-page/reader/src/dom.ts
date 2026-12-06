/** Creates an element. Text children are text nodes, so record data never becomes markup. */
export function h(
	tag: string,
	attributes: Record<string, string | undefined> = {},
	...children: (Node | string | null | undefined)[]
): HTMLElement {
	const element = document.createElement(tag);
	for (const [name, value] of Object.entries(attributes)) {
		if (value !== undefined) element.setAttribute(name, value);
	}
	element.append(...children.filter((child): child is Node | string => child != null));
	return element;
}

/** Only links a visitor can safely follow; anything else goes nowhere. */
export function safeHref(uri: unknown): string {
	return typeof uri === 'string' && /^(https?:|mailto:|tel:|#|data:text\/vcard[;,])/i.test(uri)
		? uri
		: '#';
}
