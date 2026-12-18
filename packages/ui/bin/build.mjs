import { copyFile, rm } from 'node:fs/promises';
import path from 'node:path';
import { Extractor, ExtractorConfig } from '@microsoft/api-extractor';
import { build } from 'esbuild';
import { sassPlugin, postcssModules } from 'esbuild-sass-plugin';

const options = {
	entryPoints: [ 'src/index.ts' ],
	bundle: true,
	packages: 'external',
	platform: 'node',
	target: 'es2024',
	sourcemap: true,
	outdir: 'dist',
	plugins: [
		sassPlugin( {
			filter: /\.module\.(css|scss)$/,
			embedded: true,
			transform: postcssModules( { generateScopedName: 'a8cui-[contenthash:base64:6]' } ),
		} ),
	],
};

// One after the other: both write the same `index.css`.
await build( { ...options, format: 'esm', splitting: true } );
await build( {
	...options,
	format: 'cjs',
	outExtension: { '.js': '.cjs' },
	// esbuild exports read-only getters; plain properties, as tsup's output had, let consumers' tests
	// replace an export in place.
	footer: {
		js: "module.exports = Object.defineProperty( { ...module.exports }, '__esModule', { value: true } );",
	},
} );

// Roll the declarations `tsc` wrote to `dist/types` into one file: the sources import without
// file extensions, which Node's resolution can't follow across separate declaration files.
const result = Extractor.invoke(
	ExtractorConfig.prepare( {
		configObject: {
			projectFolder: process.cwd(),
			mainEntryPointFilePath: path.resolve( 'dist/types/index.d.ts' ),
			compiler: { tsconfigFilePath: path.resolve( 'tsconfig.build.json' ) },
			dtsRollup: { enabled: true, untrimmedFilePath: path.resolve( 'dist/index.d.ts' ) },
			apiReport: { enabled: false },
			docModel: { enabled: false },
			tsdocMetadata: { enabled: false },
		},
		configObjectFullPath: undefined,
		packageJsonFullPath: path.resolve( 'package.json' ),
	} ),
	{ localBuild: true, showVerboseMessages: false }
);
if ( ! result.succeeded ) {
	throw new Error( 'api-extractor reported errors.' );
}
await copyFile( 'dist/index.d.ts', 'dist/index.d.cts' );
await rm( 'dist/types', { recursive: true } );
