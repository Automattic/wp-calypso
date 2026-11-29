import { configDefaults, defineConfig } from 'vitest/config';

export default defineConfig( {
	test: {
		projects: [
			'packages/*/vitest.config.{js,mjs,cjs,ts,mts}',
			// Not installed unless it's added back to the root `workspaces`; it runs its own `test` script.
			'!packages/wp-babel-makepot/vitest.config.mjs',
		],
		// eslint-plugin-wpcalypso loads its own modules with `require()`, which Vitest's watcher can't follow.
		forceRerunTriggers: [
			...configDefaults.forceRerunTriggers,
			'**/packages/eslint-plugin-wpcalypso/lib/**/*.js',
		],
	},
} );
