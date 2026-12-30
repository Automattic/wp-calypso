import { createRequire } from 'node:module';
import path from 'node:path';
import dsTokenFallbacksCss from '@wordpress/theme-build-tools/postcss-plugins/postcss-ds-token-fallbacks';
import dsTokenFallbacksJs from '@wordpress/theme-build-tools/vite-plugins/vite-ds-token-fallbacks';
import { mergeConfig } from 'vite';
import { CALYPSO_SRC, root } from '../../../build-tools/vite/base.mjs';
import { workspaceDeepImportAliases } from '../../../build-tools/vite/dev.mjs';

const require = createRequire( import.meta.url );

/**
 * @param {Object}                 options
 * @param {string[]}               [options.stories]
 * @param {import('vite').Alias[]} [options.aliases] Entries added before the shared `resolve.alias` ones.
 */
export default function storybookViteConfig( {
	stories = [ '../src/**/*.stories.{js,jsx,ts,tsx}' ],
	aliases = [],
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
				plugins: [ dsTokenFallbacksJs() ],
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
						...aliases,
						...workspaceDeepImportAliases(),
						// Sass doesn't resolve a package's `main`.
						{
							find: /^@automattic\/calypso-color-schemes$/,
							replacement: path.join( root, 'packages/calypso-color-schemes/css/index.css' ),
						},
					],
				},
				// Vite serves it in dev without the `server.fs` checks; the root's is Calypso's build output.
				publicDir: false,
				server: {
					fs: {
						// Vite would serve any file in the repo; stories load only from these.
						allow: [ 'client', 'packages', 'node_modules', '.storybook' ].map( ( dir ) =>
							path.join( root, dir )
						),
						// Replaces Vite's own list, which it repeats, to add the decrypted E2E secrets.
						deny: [
							'.env',
							'.env.*',
							'*.{crt,pem,key,p12,pfx,cer,der}',
							'.npmrc',
							'.yarnrc.yml',
							'**/.git/**',
							'**/*secret*.json',
							'**/calypso-e2e/src/secrets/**',
							'**/node_modules/{wp-e2e-tests,WordPressDesktop}/**',
						],
					},
					// The root Storybook's Vite root is the repo, so skip caches, build output and worktrees.
					watch: {
						ignored: [
							...[ '.cache', '.claude', 'build', 'public' ].map(
								( dir ) => `${ root }/${ dir }/**`
							),
							'**/storybook-static/**',
						],
					},
				},
				optimizeDeps: {
					rolldownOptions: {
						// Node's `util` polyfill reads it, and Storybook defines `process.env` only in builds.
						transform: { define: { 'process.env.NODE_DEBUG': 'false' } },
					},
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
					postcss: { plugins: [ dsTokenFallbacksCss ] },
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
