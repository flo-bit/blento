import type { Plugin } from 'vite';

const ENTRY = '/rich-text-editor/languages.ts';
const COPY = '?catalog';

/**
 * Keeps the editor's language catalog in one file that imports nothing. Kit loads some of the
 * same languages one by one, so the bundler would share them as dozens of files. Safari never
 * fetches a file again that failed below an `import()`, only the imported file itself: one
 * failed language would leave code plain until a reload. The catalog gets its own copies.
 */
export function languagesChunk(): Plugin {
	return {
		name: 'blento-languages-chunk',
		apply: 'build',
		enforce: 'pre',
		applyToEnvironment: (environment) => environment.name === 'client',
		async resolveId(source, importer, options) {
			if (!source.startsWith('highlight.js/lib/languages/')) return;
			if (!importer || !/\/lowlight\/lib\/(all|common)\.js$/.test(importer)) return;
			const resolved = await this.resolve(source, importer, { ...options, skipSelf: true });
			return resolved && { ...resolved, id: resolved.id + COPY };
		},
		generateBundle(_, bundle) {
			for (const chunk of Object.values(bundle)) {
				if (chunk.type !== 'chunk') continue;
				const entry = chunk.facadeModuleId?.endsWith(ENTRY);
				const files = [...chunk.imports, ...chunk.dynamicImports];
				if (entry && files.length)
					this.error(`The language catalog must be one file, but imports ${files.join(', ')}`);
				if (!entry && chunk.moduleIds.some((id) => id.endsWith(COPY)))
					this.error(`${chunk.fileName} contains languages of the editor's catalog`);
			}
		}
	};
}
