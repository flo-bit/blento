import { migrate } from '@blento/legacy-migrate';

// Stand in for the authenticated command only in offline Chromium fixtures.
export async function reuseBlento(did: string) {
	const imports = Number(sessionStorage.getItem('imports') ?? '0') + 1;
	sessionStorage.setItem('imports', String(imports));
	if (location.search.includes('broken')) return { problem: 'Missing media' };
	return sample(did, `Hello ${did}`);
}

export function sample(did: string, text: string) {
	const result = migrate({
		did,
		cards: [
			{
				uri: `at://${did}/app.blento.card/hello`,
				value: {
					$type: 'app.blento.card',
					cardType: 'text',
					cardData: { text },
					page: 'blento.self',
					version: 2,
					x: 0,
					y: 0,
					w: 4,
					h: 2,
					mobileX: 0,
					mobileY: 0,
					mobileW: 8,
					mobileH: 4
				}
			}
		]
	})!;
	return {
		doc: {
			did,
			origin: 'legacy',
			site: { cid: null, value: result.site.value },
			pages: result.pages.map((p) => ({
				cid: null,
				rkey: p.uri.split('/').pop(),
				key: p.legacyPage,
				value: p.value
			})),
			tasks: result.todo,
			deleted: []
		}
	};
}
