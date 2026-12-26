import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { build, type Rolldown } from 'vite';
import { expect, test } from 'vitest';
import { languagesChunk } from './languages-chunk';

const languages = fileURLToPath(new URL('./languages.ts', import.meta.url));
// The file Kit's `import('highlight.js/lib/languages/python')` resolves to.
const python = createRequire(createRequire(import.meta.url).resolve('lowlight'))
	.resolve('highlight.js/lib/languages/python')
	.replace('/highlight.js/lib/', '/highlight.js/es/');

/** The chunks of an app that loads the catalog, and one language by itself as Kit does. */
async function chunks(plugins: ReturnType<typeof languagesChunk>[]) {
	const result = (await build({
		configFile: false,
		logLevel: 'silent',
		plugins: [
			{
				name: 'app',
				resolveId: (id) => (id === 'virtual:app' ? id : undefined),
				load: (id) =>
					id === 'virtual:app'
						? `export const all = () => import(${JSON.stringify(languages)}); export const one = () => import(${JSON.stringify(python)});`
						: undefined
			},
			...plugins
		],
		build: {
			write: false,
			minify: false,
			rolldownOptions: { input: 'virtual:app', preserveEntrySignatures: 'strict' }
		}
	})) as Rolldown.RolldownOutput;
	const output = result.output.filter((file) => file.type === 'chunk');
	const of = (path: string) => output.find((chunk) => chunk.facadeModuleId === path);
	return { catalog: of(languages), python: of(python) };
}

test('the catalog is one file that imports nothing, and single languages stay small', async () => {
	// Without the plugin the shared language is a file of its own, which Safari cannot retry.
	expect((await chunks([])).catalog?.imports).not.toEqual([]);

	const built = await chunks([languagesChunk()]);
	expect(built.catalog?.imports).toEqual([]);
	expect(built.catalog?.dynamicImports).toEqual([]);
	expect(built.catalog?.code).toContain('1C:Enterprise');
	expect(built.python?.moduleIds).toEqual([python]);
}, 30_000);

test('the app is built with it', () => {
	const config = readFileSync(new URL('../../../../vite.config.ts', import.meta.url), 'utf8');
	expect(config).toMatch(/^\t\tlanguagesChunk\(\)/m);
});
