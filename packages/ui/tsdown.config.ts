import path from 'path';
import dsTokenFallbacks from '@wordpress/theme-build-tools/postcss-plugins/postcss-ds-token-fallbacks';
import { defineConfig } from 'tsdown';

export default defineConfig( {
	entry: [ 'src/index.ts' ],
	format: [ 'esm', 'cjs' ],
	platform: 'neutral',
	fixedExtension: false,
	outDir: 'dist',
	clean: true,
	sourcemap: true,
	dts: {
		generator: 'tsgo',
		tsgo: { moduleUrl: import.meta.resolve( '@typescript/native' ) },
	},
	css: {
		fileName: 'index.css',
		transformer: 'postcss',
		postcss: { plugins: [ dsTokenFallbacks ] },
		preprocessorOptions: {
			// Resolves `@use "calypso/…"` through the `calypso` link in the repo's `node_modules`.
			scss: { loadPaths: [ path.resolve( import.meta.dirname, '../../node_modules' ) ] },
		},
		modules: {
			generateScopedName: 'a8cui-[contenthash:base64:6]',
		},
	},
} );
