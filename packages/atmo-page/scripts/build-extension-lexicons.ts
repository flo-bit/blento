/** Writes `lexicons/app/blento/content/<name>.json` from the table in `src/extensions.ts`. */
import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { extensionLexicon, extensions, type ExtensionName } from '../src/extensions.ts';

const dir = fileURLToPath(new URL('../lexicons/app/blento/content/', import.meta.url));
rmSync(dir, { recursive: true, force: true });
mkdirSync(dir, { recursive: true });
for (const name of Object.keys(extensions) as ExtensionName[]) {
	writeFileSync(`${dir}${name}.json`, JSON.stringify(extensionLexicon(name), null, '\t') + '\n');
}
console.log(`wrote ${Object.keys(extensions).length} extension lexicons`);
