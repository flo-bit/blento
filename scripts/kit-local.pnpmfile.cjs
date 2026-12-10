const { existsSync, readFileSync, realpathSync } = require('node:fs');
const { join, resolve } = require('node:path');

const root = resolve(__dirname, '..');

// ATMO_KIT_PATH wins; otherwise a gitignored .atmo-kit-path file holds this worktree's choice.
function configuredPath() {
	if (process.env.ATMO_KIT_PATH) return process.env.ATMO_KIT_PATH;
	try {
		return readFileSync(join(root, '.atmo-kit-path'), 'utf8').trim() || undefined;
	} catch {
		return undefined;
	}
}

function localKitPath() {
	if (process.env.CI && !['false', '0'].includes(process.env.CI.toLowerCase())) {
		throw new Error('Local kit mode is disabled in CI. Use the committed registry dependencies.');
	}

	const directory = resolve(root, configuredPath() || '../../../00-atmo-kit/kit');
	let manifest;
	try {
		manifest = JSON.parse(readFileSync(join(directory, 'package.json'), 'utf8'));
	} catch {
		throw new Error(
			`No kit checkout at ${directory}. Set ATMO_KIT_PATH or .atmo-kit-path to its package directory.`
		);
	}
	if (manifest.name !== '@atmo-dev/kit') {
		throw new Error(`${directory} is not an @atmo-dev/kit package.`);
	}
	for (const file of [
		'dist/index.js',
		'dist/index.d.ts',
		'dist/theme.css',
		'dist/events.js',
		'dist/events-data.js',
		'dist/page/index.js',
		'dist/page/index.d.ts',
		'dist/page/page.css',
		'dist/page/theme/index.js',
		'dist/page/theme/index.d.ts',
		'dist/page/editor/core/index.js',
		'dist/page/editor/core/index.d.ts'
	]) {
		if (!existsSync(join(directory, file))) {
			throw new Error(
				`Missing ${file} in ${directory}. Run pnpm install and pnpm prepack there first.`
			);
		}
	}
	return realpathSync(directory);
}

module.exports = {
	localKitPath,
	hooks: {
		updateConfig(config) {
			return {
				...config,
				// Keep reading the committed graph, but save only the node_modules state.
				// Unlike --no-lockfile, this retains locked versions of unrelated packages.
				useLockfile: true,
				saveLockfile: false,
				frozenLockfile: false,
				overrides: {
					...config.overrides,
					'@atmo-dev/kit': `link:${localKitPath()}`
				}
			};
		}
	}
};
