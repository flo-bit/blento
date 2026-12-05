import { defineConfig } from 'vitest/config';
import { sveltekit } from '@sveltejs/kit/vite';

export default defineConfig({
	plugins: [sveltekit()],
	ssr: { noExternal: ['i18n-iso-countries', 'plyr'] },
	test: {
		include: ['src/**/*.test.ts']
	}
});
