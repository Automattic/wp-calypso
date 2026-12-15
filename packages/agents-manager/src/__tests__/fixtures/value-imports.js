// eslint-disable-next-line import/no-nodejs-modules
import fs from 'fs';
import path from 'path';
import { parseSync } from 'oxc-parser';

export const SOURCE_DIRECTORY = path.join( __dirname, '..', '..' );
const SELF_IMPORT_PREFIX = '@automattic/agents-manager/src/';
// Code extensions in webpack's resolve order, so the walk reaches the file the build bundles.
export const CODE_EXTENSIONS = [ '.js', '.jsx', '.ts', '.tsx' ];

export const isLocalImport = ( specifier ) =>
	specifier.startsWith( '.' ) || specifier.startsWith( SELF_IMPORT_PREFIX );

const isFile = ( file ) => fs.statSync( file, { throwIfNoEntry: false } )?.isFile() ?? false;

export const toSourceRelativePath = ( file ) => path.relative( SOURCE_DIRECTORY, file );

export function resolveLocalImport( fromFile, specifier ) {
	const base = specifier.startsWith( SELF_IMPORT_PREFIX )
		? path.join( SOURCE_DIRECTORY, specifier.slice( SELF_IMPORT_PREFIX.length ) )
		: path.resolve( path.dirname( fromFile ), specifier );

	return [
		base,
		...CODE_EXTENSIONS.map( ( extension ) => base + extension ),
		...CODE_EXTENSIONS.map( ( extension ) => path.join( base, `index${ extension }` ) ),
	].find( isFile );
}

const isTypeOnly = ( { importKind, exportKind } ) => ( importKind ?? exportKind ) === 'type';

// An empty clause (`import {} from 'x'`) still loads the module.
const areAllTypeOnly = ( specifiers = [] ) =>
	specifiers.length > 0 && specifiers.every( isTypeOnly );

// Top-level statements only, so `import()` and `typeof import()` are skipped.
export function getValueImports( file ) {
	const { program, errors } = parseSync( file, fs.readFileSync( file, 'utf8' ) );
	// A file that fails to parse has an empty `body`, which would hide its imports.
	if ( errors.length ) {
		throw new Error( `Can’t parse ${ toSourceRelativePath( file ) }: ${ errors[ 0 ].message }` );
	}

	// Only imports and re-exports have a `source`.
	return program.body
		.filter(
			( statement ) =>
				statement.source && ! isTypeOnly( statement ) && ! areAllTypeOnly( statement.specifiers )
		)
		.map( ( statement ) => statement.source.value );
}

/**
 * Walks the local value imports reachable from `entryFile`, breadth first, so each chain
 * is a shortest one. Calls `visit( specifier, chain, resolved )` for every value import,
 * with the source-relative paths from the entry to the importing file and, for a local
 * import, the file it resolves to. `visit` returns `true` to stop the walk below that import.
 */
export function walkValueImports( entryFile, visit ) {
	// Maps each reached file to its import chain. Adding while iterating walks breadth first.
	const chains = new Map( [ [ entryFile, [ toSourceRelativePath( entryFile ) ] ] ] );

	for ( const [ file, chain ] of chains ) {
		for ( const specifier of getValueImports( file ) ) {
			let resolved;
			if ( isLocalImport( specifier ) ) {
				resolved = resolveLocalImport( file, specifier );
				if ( ! resolved ) {
					throw new Error(
						`Can’t resolve '${ specifier }' imported by ${ toSourceRelativePath( file ) }.`
					);
				}
			}

			if ( visit( specifier, chain, resolved ) || ! resolved ) {
				continue;
			}

			if ( CODE_EXTENSIONS.includes( path.extname( resolved ) ) && ! chains.has( resolved ) ) {
				chains.set( resolved, [ ...chain, toSourceRelativePath( resolved ) ] );
			}
		}
	}
}
