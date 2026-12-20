// The static server and browser navigation guards accept the same fictional pages.
export const handle = 'mina.example';
export const did = 'did:example:mina';
export const site = `/p/${handle}`;
export const editor = `/${handle}/edit`;

export function isPage(path) {
	return (
		['/', '/edit/try', editor, site, `/${did}`, `/${did}/edit`].includes(path) ||
		path.startsWith(`${site}/`)
	);
}

export function local(href) {
	if (!URL.canParse(href, location.href)) return false;
	const url = new URL(href, location.href);
	return (
		url.origin === location.origin &&
		url.protocol === 'http:' &&
		!url.username &&
		!url.password &&
		isPage(url.pathname)
	);
}
