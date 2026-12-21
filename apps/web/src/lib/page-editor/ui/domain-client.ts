import type { EditorState } from '../editor.svelte.ts';

export async function domainRequest(
	did: string,
	options: {
		free?: boolean;
		name?: string;
		previous?: string;
		method?: 'GET' | 'POST' | 'DELETE';
		body?: object;
		signal?: AbortSignal;
	}
) {
	const { free, name, previous, method = 'GET', body, signal } = options;
	const path = free
		? '/api/subdomain?v=3' + (name ? `&name=${encodeURIComponent(name)}` : '')
		: '/api/activate-domain/v3';
	const unavailable = () => {
		throw new Error('Couldn’t confirm the address. Reopen Domains and try again.');
	};
	const response = await fetch(path, {
		method,
		signal,
		cache: 'no-store',
		redirect: 'error',
		headers: {
			'x-expected-did': did,
			'content-type': 'application/json',
			...(previous ? { 'x-previous-name': previous } : {})
		},
		body: body && JSON.stringify(body)
	}).catch(unavailable);
	const data = await response.json().catch(unavailable);
	if (!response.ok) throw new Error(data.error || 'Reopen Domains and try again.');
	return data;
}

export function editCanonical(ed: EditorState, url: string | null | undefined) {
	if (url === undefined || url === ed.doc.site.value.canonicalUrl) return true;
	return ed.edit((draft) => {
		if (url === null) delete draft.site.value.canonicalUrl;
		else draft.site.value.canonicalUrl = url;
	});
}
