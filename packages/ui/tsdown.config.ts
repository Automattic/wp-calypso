import path from 'path';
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
		// `typescript` is TypeScript 6, which has no declaration emit API for this generator.
		tsgo: { moduleUrl: import.meta.resolve( '@typescript/native' ) },
	},
	css: {
		fileName: 'index.css',
		transformer: 'postcss',
		preprocessorOptions: {
			// Resolves `@use "calypso/…"` through the `calypso` link in the repo's `node_modules`.
			scss: { loadPaths: [ path.resolve( import.meta.dirname, '../../node_modules' ) ] },
		},
		modules: {
			generateScopedName: 'a8cui-[contenthash:base64:6]',
		},
	},
} );
