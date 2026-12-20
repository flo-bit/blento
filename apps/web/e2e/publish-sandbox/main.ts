import './style.css';

declare const __PLAYGROUND_ORIGIN__: string;
if (!import.meta.env.PROD || location.origin !== __PLAYGROUND_ORIGIN__)
	throw Error('Use the isolated local fixture server.');

// As in SystemMode, but before mount and without an inline script.
const appearance = matchMedia('(prefers-color-scheme: light)');
function mode() {
	document.documentElement.classList.toggle('dark', !appearance.matches);
	document.documentElement.style.colorScheme = appearance.matches ? 'light' : 'dark';
}
mode();
appearance.addEventListener('change', mode);
const { account, did, site, signedIn, local } = await import('./session.ts');
if (location.pathname === `/${did}`) history.replaceState(null, '', site);
const { repo } = await import('./repo.ts');
const read = window.fetch.bind(window);
window.fetch = async (input, init = {}) => {
	const url = new URL(input instanceof Request ? input.url : input, location.href);
	if (
		url.origin === location.origin &&
		url.protocol === 'http:' &&
		!url.username &&
		!url.password
	) {
		const method = init.method ?? (input instanceof Request ? input.method : 'GET');
		const mock = account(url, { ...init, method });
		if (mock) return mock;
		if (method !== 'GET') throw Error('Offline publishing sandbox');
		const image =
			/^\/img\/(?:feed_fullsize|feed_thumbnail)\/plain\/did:example:mina\/(b[a-z2-7]{20,100})@jpeg$/.exec(
				url.pathname
			);
		if (image && signedIn() && !url.search) {
			const file = repo.blobs.get(image[1]);
			return file
				? new Response(file.bytes.slice(), { headers: { 'Content-Type': file.mimeType } })
				: new Response(null, { status: 404 });
		}
		if (url.pathname.startsWith('/home/'))
			return read(url, { credentials: 'omit', redirect: 'error' });
	}
	if (url.protocol === 'blob:' || url.protocol === 'data:') return read(input, init);
	throw Error('Offline publishing sandbox');
};

// CSP confines resources, not top-level navigations. Strip external destinations, including
// template links and dynamically pasted links, before they can open a tab or another app.
Object.defineProperty(navigator, 'share', { value: undefined });
const open = window.open.bind(window);
window.open = (url, target, features) =>
	url && local(String(url)) ? open(url, target, features) : null;
function isDownload(link: Element | null) {
	const href = link?.getAttribute('href') ?? '';
	return (
		link?.hasAttribute('download') &&
		(href.startsWith('data:image/png') || href.startsWith(`blob:${location.origin}/`))
	);
}
function protect(link: Element) {
	if (isDownload(link)) return;
	const href = link.getAttribute('href');
	if (href && !local(href)) link.removeAttribute('href');
}
new MutationObserver((changes) => {
	for (const change of changes) {
		if (
			change.type === 'attributes' &&
			change.target instanceof Element &&
			change.target.matches('a')
		)
			protect(change.target);
		for (const node of change.addedNodes) {
			if (!(node instanceof Element)) continue;
			if (node.matches('a[href]')) protect(node);
			node.querySelectorAll('a[href]').forEach(protect);
		}
	}
}).observe(document.body, {
	childList: true,
	subtree: true,
	attributes: true,
	attributeFilter: ['href']
});
for (const event of ['click', 'auxclick']) {
	window.addEventListener(
		event,
		(e) => {
			const href = e.target instanceof Element && e.target.closest('a')?.getAttribute('href');
			if (
				href &&
				!local(href) &&
				!(e.target instanceof Element && isDownload(e.target.closest('a')))
			)
				e.preventDefault();
		},
		true
	);
}

const { mount } = await import('svelte');
const { default: Sandbox } = await import('./Sandbox.svelte');
mount(Sandbox, { target: document.getElementById('app')! });
