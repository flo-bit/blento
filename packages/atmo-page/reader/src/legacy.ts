/**
 * Convert on read (decision 54): a Blento site that has no `page.atmo` records yet is read from
 * its legacy `app.blento.*` records and shown through the migration mapping. Not part of the
 * format reader itself; it shows what an unmigrated site looks like in the new format.
 */
import { migrate } from '../../src/migrate.ts';
import type { Entry, Repo } from './data.ts';

export async function legacyRepo(repo: Repo): Promise<Repo> {
	const list = (collection: string) =>
		repo.listRecords(repo.did, collection).catch(() => [] as Entry[]);
	const [cards, sections, nodes, pages, publications] = await Promise.all(
		[
			'app.blento.card',
			'app.blento.section',
			'app.blento.node',
			'app.blento.page',
			'site.standard.publication'
		].map(list)
	);
	const result = migrate({ did: repo.did, cards, sections, nodes, pages, publications });
	if (!result) throw new Error(`${repo.handle ?? repo.did} has no Blento records.`);
	const converted: Entry[] = [result.site, ...result.pages];
	const out: Repo = {
		...repo,
		async getRecord(uri) {
			const local = converted.find((entry) => entry.uri === uri);
			if (local) return (this.reads++, local.value);
			return repo.getRecord(uri);
		},
		async listRecords(did, collection) {
			if (collection !== 'page.atmo.page') return repo.listRecords(did, collection);
			out.reads++;
			return converted.filter((entry) => entry.uri.includes('/page.atmo.page/'));
		}
	};
	return out;
}
