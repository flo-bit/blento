import { defineLexiconConfig } from '@atcute/lex-cli';

export default defineLexiconConfig({
	generate: {
		files: ['lexicons/**/*.json'],
		outdir: 'src/lexicons/',
		imports: ['@atcute/atproto', '@atcute/bluesky'],
		clean: true
	}
});
