/**
 * PROTOTYPE: serves a Vite production build of the client. Spike code, not for merging.
 *
 * Turns `public/<out>/.vite/manifest.json` into the shape of `build/assets.json` and registers it
 * as the `assets-provider`. Two additions to that shape, read by `server/middleware/assets`:
 *  - `preloads[ name ]`: the chunks an entry imports statically, for `<link rel="modulepreload">`
 *  - `combinedRtl`: the stylesheets hold both directions, so `css.rtl` is `css.ltr`
 */
const fs = require( 'fs' );
const path = require( 'path' );

function readJson( file ) {
	return JSON.parse( fs.readFileSync( file, 'utf8' ) );
}

/**
 * @param {string} outDir  the client build folder, e.g. `<root>/public/vite`
 * @param {string} base    its public path, e.g. `/calypso/vite/`
 * @returns {{ manifests: string[], assets: Record<string, string[]>, preloads: Record<string, string[]> }}
 */
function manifestToAssets( outDir, base ) {
	const manifest = readJson( path.join( outDir, '.vite/manifest.json' ) );
	const sections = readJson( path.join( outDir, '.vite/calypso-sections.json' ) );
	const url = ( file ) => base + file;

	// A chunk and everything it imports statically, dependencies first.
	const closure = ( key, seen = new Set(), order = [] ) => {
		if ( seen.has( key ) ) {
			return order;
		}
		seen.add( key );
		for ( const dep of manifest[ key ].imports ?? [] ) {
			closure( dep, seen, order );
		}
		order.push( key );
		return order;
	};
	const cssOf = ( keys ) => [ ...new Set( keys.flatMap( ( key ) => manifest[ key ].css ?? [] ) ) ];

	const assets = {};
	const preloads = {};
	const entryKeys = {};
	for ( const [ key, chunk ] of Object.entries( manifest ) ) {
		if ( chunk.isEntry ) {
			entryKeys[ chunk.name ] = key;
		}
	}
	for ( const [ name, key ] of Object.entries( entryKeys ) ) {
		const keys = closure( key );
		// Only the entry is a script: the browser follows its imports.
		assets[ name ] = [ ...cssOf( keys ).map( url ), url( manifest[ key ].file ) ];
		preloads[ name ] = keys.filter( ( k ) => k !== key ).map( ( k ) => url( manifest[ k ].file ) );
	}

	// A section loads on top of `entry-main`, as in webpack's chunk groups: list what it adds.
	const mainKeys = new Set( entryKeys[ 'entry-main' ] ? closure( entryKeys[ 'entry-main' ] ) : [] );
	const mainCss = new Set( cssOf( [ ...mainKeys ] ) );
	for ( const [ name, keys ] of Object.entries( sections ) ) {
		const seen = new Set();
		const order = [];
		for ( const key of keys ) {
			if ( manifest[ key ] ) {
				closure( key, seen, order );
			}
		}
		const extra = order.filter( ( key ) => ! mainKeys.has( key ) );
		assets[ name ] = [
			...cssOf( order )
				.filter( ( file ) => ! mainCss.has( file ) )
				.map( url ),
			...extra.map( ( key ) => url( manifest[ key ].file ) ),
		];
	}

	return { manifests: [], assets, preloads, combinedRtl: true };
}

module.exports = function viteProdBundler( app ) {
	const outName = process.env.SPIKE_OUT || 'vite';
	const outDir = path.join( process.cwd(), 'public', outName );
	const started = Date.now();
	const assets = manifestToAssets( outDir, `/calypso/${ outName }/` );
	console.log(
		`PROTOTYPE: serving the Vite production build in public/${ outName } ` +
			`(${ Object.keys( assets.assets ).length } chunk groups, manifest read in ${ Date.now() - started }ms)`
	);
	app.set( 'bundler', 'vite-prod' );
	app.set( 'assets-provider', () => assets );
};

module.exports.manifestToAssets = manifestToAssets;
