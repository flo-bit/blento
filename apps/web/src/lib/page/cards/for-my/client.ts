/**
 * The app that wrote an activity (`createdWith.clientId`), from its OAuth client metadata, checked
 * as https://www.for-my.space/docs/conventions asks: the document names itself, links are https on
 * the client's own site, and the activity link template has only `{did}` and `{rkey}`. Pure.
 */
export interface ForMyClient {
	name: string;
	/** https, on the client's site. */
	logo?: string;
	/** https, on the client's site: where the app is, when there is no activity link. */
	home?: string;
	/** `space.for-my.activity_url_template`, checked. */
	template?: string;
}

const DID = /^did:[a-z]+:[a-zA-Z0-9._:%-]{1,2048}$/;
const RKEY = /^[a-zA-Z0-9._:~-]{1,512}$/;
const PLACEHOLDER = /\{([^}]*)\}/g;

function httpsUrl(value: unknown): URL | undefined {
	if (typeof value !== 'string' || value.length > 2048) return undefined;
	try {
		const url = new URL(value);
		return url.protocol === 'https:' && !url.username && !url.password ? url : undefined;
	} catch {
		return undefined;
	}
}

/** The same host, or one a subdomain of the other (`app.example.com` and `example.com`). */
function sameSite(a: string, b: string) {
	return a === b || a.endsWith(`.${b}`) || b.endsWith(`.${a}`);
}

/** The metadata document of `clientId` as the cards may show it; undefined if it does not pass. */
export function readClient(metadata: unknown, clientId: string): ForMyClient | undefined {
	const doc = metadata && typeof metadata === 'object' ? (metadata as Record<string, unknown>) : {};
	const id = httpsUrl(clientId);
	if (!id || doc.client_id !== clientId) return undefined;
	const onSite = (value: unknown) => {
		const url = httpsUrl(value);
		return url && sameSite(url.hostname, id.hostname) ? url.href : undefined;
	};
	const name =
		typeof doc.client_name === 'string' && doc.client_name.trim()
			? doc.client_name.trim().slice(0, 60)
			: id.hostname;
	const raw = doc['space.for-my.activity_url_template'];
	const placeholders =
		typeof raw === 'string' ? [...raw.matchAll(PLACEHOLDER)].map((m) => m[1]) : [];
	const template =
		typeof raw === 'string' &&
		placeholders.length &&
		placeholders.every((key) => key === 'did' || key === 'rkey') &&
		onSite(raw.replaceAll('{did}', 'did').replaceAll('{rkey}', 'rkey'))
			? raw
			: undefined;
	const client: ForMyClient = {
		name,
		logo: onSite(doc.logo_uri),
		home: onSite(doc.client_uri),
		template
	};
	for (const key of Object.keys(client) as (keyof ForMyClient)[])
		if (client[key] === undefined) delete client[key];
	return client;
}

/** A client as a relay or stored data gives it, held to the same checks as the metadata. */
export function checkRelayed(value: unknown, clientId: string): ForMyClient | undefined {
	if (!value || typeof value !== 'object') return undefined;
	const client = value as Record<string, unknown>;
	return readClient(
		{
			client_id: clientId,
			client_name: client.name,
			logo_uri: client.logo,
			client_uri: client.home,
			'space.for-my.activity_url_template': client.template
		},
		clientId
	);
}

/** Where the activity `at://did/…/rkey` opens in the app that wrote it, else the app's home. */
export function clientLink(client: ForMyClient | undefined, uri: string | undefined) {
	if (!client) return undefined;
	const [, , did, , rkey] = (uri ?? '').split('/');
	if (client.template && DID.test(did ?? '') && RKEY.test(rkey ?? '')) {
		const href = client.template.replaceAll('{did}', did).replaceAll('{rkey}', rkey);
		// The values cannot leave the path, but the expanded link is checked again all the same.
		const url = httpsUrl(href);
		const base = httpsUrl(client.template.replaceAll('{did}', 'did').replaceAll('{rkey}', 'rkey'));
		if (url && base && url.hostname === base.hostname) return url.href;
	}
	return client.home;
}
