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
	});
	const data = await response.json();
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
