/**
 * "Delete all my data": every record this app keeps in an account. Legacy `app.blento.*` records
 * first; then, where the `page.atmo` write path is on for the account, the pages of its site and
 * `page.atmo.site/self` last. The site record is what publishes the site, so it only goes once
 * nothing is left behind it, and a delete that stops midway can be repeated.
 */
type Entry = { uri: string; value?: Record<string, unknown> };

export const LEGACY_COLLECTIONS = [
	'app.blento.card',
	'app.blento.page',
	'app.blento.section',
	'app.blento.settings',
	'site.standard.publication'
] as const;

const SITE = 'page.atmo.site';
const PAGE = 'page.atmo.page';
type Collection = (typeof LEGACY_COLLECTIONS)[number] | typeof SITE | typeof PAGE;

const rkeyOf = (uri: string) => uri.split('/')[4];

export async function deleteSiteData(io: {
	did: string;
	/** Whether the `page.atmo` write path is on for this account (the server refuses otherwise). */
	atmo: boolean;
	list(collection: Collection): Promise<Entry[]>;
	/** False when the record could not be deleted. A record that is not there counts as deleted. */
	remove(collection: Collection, rkey: string): Promise<boolean>;
}): Promise<void> {
	for (const collection of LEGACY_COLLECTIONS) {
		for (const record of await io.list(collection)) {
			const rkey = rkeyOf(record.uri);
			if (!rkey) continue;
			// Other apps keep publications too.
			if (collection === 'site.standard.publication' && !rkey.startsWith('blento.')) continue;
			await io.remove(collection, rkey);
		}
	}
	if (!io.atmo) return;

	const failed = () => new Error('Your published site could not be deleted. Please try again.');
	const site = `at://${io.did}/${SITE}/self`;
	for (const record of await io.list(PAGE)) {
		const rkey = rkeyOf(record.uri);
		// Only this site's pages: other `page.atmo` sites in the account are not Blento's.
		if (!rkey || record.value?.site !== site) continue;
		if (!(await io.remove(PAGE, rkey))) throw failed();
	}
	if (!(await io.remove(SITE, 'self'))) throw failed();
}
