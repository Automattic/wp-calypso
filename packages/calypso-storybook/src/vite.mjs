import { createRequire } from 'node:module';
import path from 'node:path';
import { mergeConfig } from 'vite';
import { CALYPSO_SRC, root } from '../../../build-tools/vite/base.mjs';
import { workspaceDeepImportAliases } from '../../../build-tools/vite/dev.mjs';

const require = createRequire( import.meta.url );

/**
 * @param {Object}   options
 * @param {string[]} [options.stories]
 */
export default function storybookViteConfig( { stories } = {} ) {
	return {
		framework: {
			// Resolved from here, since the Storybook packages can't see this package's dependencies.
			name: path.dirname( require.resolve( '@storybook/react-vite/package.json' ) ),
			options: {},
		},
		stories: stories && stories.length ? stories : [ '../src/**/*.stories.{js,jsx,ts,tsx}' ],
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
						...workspaceDeepImportAliases(),
						// Sass doesn't resolve a package's `main`.
						{
							find: /^@automattic\/calypso-color-schemes$/,
							replacement: path.join( root, 'packages/calypso-color-schemes/css/index.css' ),
						},
					],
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
