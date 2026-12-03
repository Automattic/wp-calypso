import { configDefaults, defineConfig } from 'vitest/config';

export default defineConfig( {
	test: {
		projects: [ 'packages/*/vitest.config.{js,mjs,cjs,ts,mts}' ],
		// eslint-plugin-wpcalypso loads its own modules with `require()`, which Vitest's watcher can't follow.
		forceRerunTriggers: [
			...configDefaults.forceRerunTriggers,
			'**/packages/eslint-plugin-wpcalypso/lib/**/*.js',
		],
	},
} );
