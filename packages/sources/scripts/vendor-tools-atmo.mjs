/**
 * Copies the `tools.atmo.api.*` lexicons from a tools-atmo checkout into `lexicons/`.
 *   node scripts/vendor-tools-atmo.mjs <path to tools-atmo/lexicons>
 *
 * atcute's generator refuses an object nested directly inside an object (the Lexicon spec has no
 * such property type), so nested objects are hoisted into their own definition, named after the
 * property. The JSON on the wire is the same.
 */
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const from = join(process.argv[2] ?? '', 'tools/atmo/api');
const to = new URL('../lexicons/tools/atmo/api/', import.meta.url).pathname;
mkdirSync(to, { recursive: true });

for (const file of readdirSync(from).filter((name) => name.endsWith('.json'))) {
	const doc = JSON.parse(readFileSync(join(from, file), 'utf8'));
	const hoist = (object) => {
		for (const [name, property] of Object.entries(object.properties ?? {})) {
			if (property.type !== 'object') continue;
			if (doc.defs[name]) throw new Error(`${doc.id}: cannot hoist ${name}, the name is taken`);
			hoist(property);
			doc.defs[name] = property;
			object.properties[name] = { type: 'ref', ref: `#${name}` };
		}
	};
	for (const def of Object.values(doc.defs)) {
		if (def.type === 'object') hoist(def);
		if (def.output?.schema?.type === 'object') hoist(def.output.schema);
	}
	writeFileSync(join(to, file), JSON.stringify(doc, null, '\t') + '\n');
}
