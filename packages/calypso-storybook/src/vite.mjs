import { createRequire } from 'node:module';
import path from 'node:path';
import { mergeConfig } from 'vite';
import { CALYPSO_SRC, root } from '../../../build-tools/vite/base.mjs';
import { workspaceDeepImportAliases } from '../../../build-tools/vite/dev.mjs';

const require = createRequire( import.meta.url );

/**
 * @param {Object}   options
 * @param {string[]}               [options.stories]
 * @param {Record<string, string>} [options.aliases] Module ids mapped to file paths.
 */
export default function storybookViteConfig( {
	stories = [ '../src/**/*.stories.{js,jsx,ts,tsx}' ],
	aliases = {},
} = {} ) {
	return {
		framework: {
			// Resolved from here, since the Storybook packages can't see this package's dependencies.
			name: path.dirname( require.resolve( '@storybook/react-vite/package.json' ) ),
			options: {},
		},
		stories,
		addons: [ '@storybook/addon-docs', '@storybook/addon-themes' ],
		typescript: {
			check: false,
			docgenSpecifier: '@typescript/native',
		},
		viteFinal: ( config ) =>
			mergeConfig( config, {
				// Classic Calypso has JSX in .js files.
				oxc: {
					include: /\.(m?[jt]sx?)$/,
					exclude: /node_modules/,
					jsx: { runtime: 'automatic' },
				},
				resolve: {
					mainFields: [ 'browser', CALYPSO_SRC, 'module', 'main' ],
					conditions: [ CALYPSO_SRC, 'module', 'browser' ],
					alias: [
						...Object.entries( aliases ).map( ( [ find, replacement ] ) => ( {
							find: new RegExp( `^${ RegExp.escape( find ) }$` ),
							replacement,
						} ) ),
						...workspaceDeepImportAliases(),
						// Sass doesn't resolve a package's `main`.
						{
							find: /^@automattic\/calypso-color-schemes$/,
							replacement: path.join( root, 'packages/calypso-color-schemes/css/index.css' ),
						},
					],
				},
				build: {
					rolldownOptions: {
						// Thousands of dependency files start with "use client", which only React Server Components read.
						onwarn( warning, warn ) {
							if ( warning.code !== 'MODULE_LEVEL_DIRECTIVE' ) {
								warn( warning );
							}
						},
					},
				},
				css: {
					preprocessorOptions: {
						scss: {
							quietDeps: true,
							silenceDeprecations: [ 'import', 'global-builtin' ],
						},
					},
				},
			} ),
	};
}
