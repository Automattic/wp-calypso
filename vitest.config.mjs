import { globSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { isDeepStrictEqual } from 'node:util';
import { configDefaults, defineConfig } from 'vitest/config';
import base from './test/packages/vitest.config.mjs';

const withoutOwnFields = ( { test: { environment, include, ...test }, ...config } ) => ( {
	...config,
	test,
} );
const sharedSettings = withoutOwnFields( base );

// Vitest starts new workers for every project, which costs more than running most packages' tests.
// Packages that only choose their `environment` and `include` share one project per environment.
const include = { node: [], jsdom: [] };
const ownProjects = [];
for ( const path of globSync( 'packages/*/vitest.config.{js,mjs,cjs,ts,mts}', {
	cwd: import.meta.dirname,
} ).sort() ) {
	// Vitest can load configs that a plain `import()` can't; those keep their own project.
	const { default: config } = await import( resolve( import.meta.dirname, path ) ).catch(
		() => ( {} )
	);
	const files = include[ config?.test?.environment ?? 'node' ];
	if ( files && config?.test && isDeepStrictEqual( withoutOwnFields( config ), sharedSettings ) ) {
		files.push( ...config.test.include.map( ( glob ) => `${ dirname( path ) }/${ glob }` ) );
	} else {
		ownProjects.push( path );
	}
}

export default defineConfig( {
	test: {
		// Vitest ignores this setting in projects.
		vmMemoryLimit: base.test.vmMemoryLimit,
		projects: [
			...ownProjects,
			...Object.entries( include ).map( ( [ environment, files ] ) => ( {
				...base,
				test: { ...base.test, name: `packages (${ environment })`, environment, include: files },
			} ) ),
		],
		// eslint-plugin-wpcalypso loads its own modules with `require()`, which Vitest's watcher can't follow.
		forceRerunTriggers: [
			...configDefaults.forceRerunTriggers,
			'**/packages/eslint-plugin-wpcalypso/lib/**/*.js',
		],
	},
} );
