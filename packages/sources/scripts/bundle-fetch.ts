/**
 * A `fetch` that serves the repository of one `@atmo-dev/kit/page` fixture bundle (DID document,
 * `getRecord`, `listRecords`) and passes every other request on. The fixture accounts do not
 * exist, so their own records can only come from the bundle.
 */
export interface Bundle {
	did: string;
	records: { uri: string; cid?: string; value: unknown }[];
}

export const FIXTURE_PDS = 'https://pds.fixture.example';
const CID = 'bafyreihdwdcefgh4dqkjv67uzcmw7ojee6xedzdetojuzjevtenxquvyku';

export function bundleFetch(bundle: Bundle, next: typeof fetch = fetch): typeof fetch {
	const answer = (status: number, body: unknown) =>
		new Response(JSON.stringify(body), {
			status,
			headers: { 'content-type': 'application/json' }
		});
	return (async (input: RequestInfo | URL, init?: RequestInit) => {
		const url = new URL(String(input));
		if (url.href === `https://plc.directory/${bundle.did}`) {
			return answer(200, {
				id: bundle.did,
				service: [
					{ id: '#atproto_pds', type: 'AtprotoPersonalDataServer', serviceEndpoint: FIXTURE_PDS }
				]
			});
		}
		if (url.origin !== FIXTURE_PDS) return next(input, init);
		const param = (name: string) => url.searchParams.get(name) ?? '';
		const prefix = `at://${param('repo')}/${param('collection')}/`;
		const record = (entry: Bundle['records'][number]) => ({ cid: CID, ...entry });
		if (url.pathname === '/xrpc/com.atproto.repo.getRecord') {
			const found = bundle.records.find((entry) => entry.uri === prefix + param('rkey'));
			return found ? answer(200, record(found)) : answer(400, { error: 'RecordNotFound' });
		}
		if (url.pathname === '/xrpc/com.atproto.repo.listRecords') {
			const records = bundle.records
				.filter((entry) => entry.uri.startsWith(prefix))
				.sort((a, b) => (a.uri < b.uri ? 1 : -1));
			if (param('reverse') === 'true') records.reverse();
			return answer(200, { records: records.slice(0, Number(param('limit')) || 50).map(record) });
		}
		return answer(404, { error: 'NotFound' });
	}) as typeof fetch;
}
