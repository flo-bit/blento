import type { Did } from '@atcute/lexicons';
import { blankDocument } from '@atmo-dev/kit/page-editor/core';
import { recordIssues } from '@atmo-dev/kit/page';
import { storedDocument, importBlento } from '#lib/page-editor/load.server.ts';
import type { Identity, Snapshot } from './storage.ts';

export async function prepare(data: Snapshot, mode: Identity['mode']) {
	const did = data.did as Did;
	const list = async (name: string) => data.records[name] ?? [];
	const read = {
		list,
		get: async (name: string, key: string) => {
			if (mode === 'Blento') {
				if (name === 'page.atmo.site') return null;
				if (
					name === 'site.standard.publication' &&
					key === 'blento.self' &&
					data.importPublication !== undefined
				)
					return data.importPublication;
			}
			return (await list(name)).find((r) => r.uri.endsWith('/' + key)) ?? null;
		}
	};
	if (mode === 'Website') {
		const doc = await storedDocument(did, read, true);
		if (
			!doc ||
			recordIssues('page.atmo.site', doc.site.value, did).length ||
			doc.pages.some((p) => recordIssues('page.atmo.page', p.value, did).length)
		)
			throw Error('This public site is incomplete or unsupported.');
		return { doc };
	}
	if (mode === 'Blento') {
		const result = await importBlento(did, read);
		if (!result.doc) throw Error(result.problem);
		return result;
	}
	const doc = blankDocument(did, '3lcqwrgw7yy22');
	doc.pages[0].value.preset = 'bento';
	doc.site.value.name =
		data.profile.displayName || (data.handle === 'handle.invalid' ? did : data.handle);
	if (data.profile.description) doc.site.value.description = data.profile.description;
	return { doc };
}
