/**
 * @vitest-environment node
 */
import path from 'path';
import { SOURCE_DIRECTORY, walkValueImports } from './fixtures/value-imports';

// A superset of every entry, so a leak found here may not reach `reader-chat`.
const PACKAGE_INDEX = path.join( SOURCE_DIRECTORY, 'index.ts' );

// `abilities` is bundled, so a leak adds bytes to every entry.
const EDITOR_PACKAGES = [
	'@wordpress/block-editor',
	'@wordpress/blocks',
	'@wordpress/core-data',
	'@wordpress/media-utils',
	'@wordpress/abilities',
];

// The renderer's main entry carries A2UI, and its stylesheet loads with it; only its
// `capabilities` entry is light.
const RENDERER_ENTRY = '@automattic/ai-ui-renderer';
const RENDERER_STYLES = `${ RENDERER_ENTRY }/style.scss`;

const isLazyOnly = ( specifier ) =>
	specifier === RENDERER_ENTRY ||
	specifier === RENDERER_STYLES ||
	EDITOR_PACKAGES.some( ( name ) => specifier === name || specifier.startsWith( `${ name }/` ) );

function findLazyImportChains() {
	const leaks = [];

	walkValueImports( PACKAGE_INDEX, ( specifier, chain ) => {
		if ( ! isLazyOnly( specifier ) ) {
			return false;
		}

		leaks.push( [ ...chain, specifier ].join( ' → ' ) );
		return true;
	} );

	return leaks;
}

// A failure lists each import chain. Read editor stores by name, drop the import, or use
// `import type`; see "No static editor imports" under Performance in AGENTS.md. Take renderer
// values from its `capabilities` entry instead.
describe( 'shared chat path', () => {
	it( 'imports editor packages and the interactive UI renderer only through `import()` or `import type`', () => {
		expect( findLazyImportChains() ).toEqual( [] );
	} );
} );
