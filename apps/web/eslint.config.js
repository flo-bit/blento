import prettier from 'eslint-config-prettier';
import js from '@eslint/js';
import { includeIgnoreFile } from '@eslint/compat';
import svelte from 'eslint-plugin-svelte';
import globals from 'globals';
import { fileURLToPath } from 'node:url';
import ts from 'typescript-eslint';
import page from './eslint/page-rules.js';
const gitignorePath = fileURLToPath(new URL('../../.gitignore', import.meta.url));

export default [
	includeIgnoreFile(gitignorePath),
	{ ignores: ['src/lexicon-types/**', 'lexicons/generated/**', '.svelte-kit/**'] },
	js.configs.recommended,
	...ts.configs.recommended,
	...svelte.configs['flat/recommended'],
	prettier,
	...svelte.configs['flat/prettier'],
	{
		languageOptions: {
			globals: {
				...globals.browser,
				...globals.node
			}
		}
	},
	{
		files: ['**/*.svelte'],

		languageOptions: {
			parserOptions: {
				parser: ts.parser
			}
		}
	},
	{
		files: ['**/*.svelte.ts'],

		languageOptions: {
			parser: ts.parser
		}
	},
	{
		rules: {
			'svelte/no-navigation-without-resolve': 'off',
			'svelte/no-at-html-tags': 'off',
			'@typescript-eslint/no-explicit-any': 'off',
			'no-unused-vars': 'off',
			'no-useless-assignment': 'off',
			'@typescript-eslint/no-unused-vars': [
				'warn',
				{
					vars: 'all',
					varsIgnorePattern: '.*',
					args: 'none',
					caughtErrors: 'none',
					enableAutofixRemoval: {
						imports: true
					}
				}
			]
		}
	},
	// The staged renderer (planning/page-editor-v3.md §1.3, §3.2, §3.5): moves to the kit as a
	// whole, so it imports nothing of the app, and its output is the same for everyone at any time.
	{
		files: ['src/lib/page/**'],
		plugins: { page },
		rules: {
			'page/boundary': 'error',
			'page/safe-attributes': 'error',
			'no-restricted-imports': [
				'error',
				{
					patterns: [
						{ regex: '^(#|\\$)lib(/|$)', message: 'src/lib/page must not import the app.' },
						{ regex: '^\\$(app|env)(/|$)', message: 'src/lib/page runs outside SvelteKit.' }
					]
				}
			],
			'no-restricted-globals': [
				'error',
				{ name: 'fetch', message: 'Read through ctx.sources (planning/page-editor-v3.md §3.2).' }
			],
			'no-restricted-properties': [
				'error',
				{ object: 'globalThis', property: 'fetch', message: 'Read through ctx.sources.' },
				{ object: 'window', property: 'fetch', message: 'Read through ctx.sources.' },
				{ object: 'self', property: 'fetch', message: 'Read through ctx.sources.' },
				{ object: 'Date', property: 'now', message: 'Render time comes as ctx.now.' },
				{ object: 'Math', property: 'random', message: 'Renders must be deterministic.' }
			],
			'no-restricted-syntax': [
				'error',
				{
					selector: "NewExpression[callee.name='Date'][arguments.length=0]",
					message: 'Render time comes as ctx.now.'
				}
			]
		}
	},
	// What bridged card types draw with (`src/lib/page/bridge`): the same rule, warn-only until
	// each type has its own view (step 4c).
	{
		files: ['src/lib/atmo/view/**/*.svelte', 'src/lib/cards/**/*.svelte'],
		ignores: [
			'**/Editing*.svelte',
			'**/Create*.svelte',
			'**/*Settings*.svelte',
			'src/lib/cards/_settings/**'
		],
		plugins: { page },
		rules: { 'page/safe-attributes': 'warn' }
	}
];
