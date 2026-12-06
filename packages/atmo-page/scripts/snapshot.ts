/** Reads repositories from the local card-usage snapshot (read-only). */
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import type { LegacyRecord, LegacyRepo } from '../src/migrate.ts';

export const SNAPSHOT =
	process.env.BLENTO_SNAPSHOT ??
	'/Users/florian/1-projects/11-atproto/01-blento/planning/card-usage/snapshot';

export function readCollection(did: string, collection: string): LegacyRecord[] {
	const file = `${SNAPSHOT}/repos/${did}/${collection}.json`;
	if (!existsSync(file)) return [];
	return (JSON.parse(readFileSync(file, 'utf8')).records ?? []) as LegacyRecord[];
}

export function readRepo(did: string): LegacyRepo {
	return {
		did,
		cards: readCollection(did, 'app.blento.card'),
		sections: readCollection(did, 'app.blento.section'),
		nodes: readCollection(did, 'app.blento.node'),
		pages: readCollection(did, 'app.blento.page'),
		publications: readCollection(did, 'site.standard.publication')
	};
}

export function listRepos(): string[] {
	return readdirSync(`${SNAPSHOT}/repos`)
		.filter((name) => name.startsWith('did:'))
		.sort();
}

export function handleOf(did: string): string | undefined {
	const file = `${SNAPSHOT}/repos/${did}/did.json`;
	if (!existsSync(file)) return undefined;
	return /"at:\/\/([^"]+)"/.exec(readFileSync(file, 'utf8'))?.[1];
}
