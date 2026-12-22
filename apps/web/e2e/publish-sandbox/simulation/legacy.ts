// Inputs for the app's importBlento. Never consult a server, index or sample feed.
import type { Reader } from '#lib/atmo/read.server.ts';
export async function legacyRecords(did: string, _db: unknown, read: Reader) {
	const publication = await read.get('site.standard.publication', 'blento.self');
	return {
		did,
		cards: await read.list('app.blento.card'),
		sections: await read.list('app.blento.section'),
		nodes: await read.list('app.blento.node'),
		pages: await read.list('app.blento.page'),
		publications: publication ? [publication] : []
	};
}
function offline(): never {
	throw Error('Offline');
}
export { offline as getClient, offline as getPDS, offline as loadView, offline as strictReader };
export const withPosts = <T>(sections: T) => sections;
export const withUpdates = withPosts;
