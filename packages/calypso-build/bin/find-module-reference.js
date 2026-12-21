/**
 * Finds the POT reference for a module listed in an app's chunks map.
 * @param {string} modulePath the module's path, as the chunks map lists it.
 * @param {string[]} references the file references in the POT, without line numbers.
 * @returns {string|undefined} the matching reference, or the module's own path when it isn't in a package.
 */
function findModuleReference( modulePath, references ) {
	// References need to be relative to the root of the project
	const ref = modulePath.replace( /^\.\.\/\.\.\//, '' );

	if ( ref.indexOf( 'packages/' ) !== 0 ) {
		return ref;
	}

	// Rewrite ref from `packages/` to match references in POT
	const withoutExtension = ref.replace( '/dist/esm/', '/src/' ).replace( /\.\w+/, '' );
	if ( /\.\w+/.test( withoutExtension ) ) {
		return withoutExtension;
	}

	// The dot ends the file name, so `utils/credits` can't match `utils/credits-access.ts`.
	return references.find( ( reference ) => reference.startsWith( `${ withoutExtension }.` ) );
}

module.exports = { findModuleReference };
