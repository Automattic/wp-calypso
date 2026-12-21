import fs from 'fs';
import path from 'path';
import type { BrowserContext, Route } from 'playwright';

// One object for the life of the module: `unroute` finds a pattern by identity.
const WPCOM_BLOCK_EDITOR_URL = /^https:\/\/widgets\.wp\.com\/wpcom-block-editor\//;

/**
 * Returns the file in a wpcom-block-editor build that answers a widgets.wp.com URL,
 * or undefined when the build has no such file. The query string, such as the
 * `?ver=` cache buster, is not part of the file name.
 *
 * @param distDir Absolute path of the build, `apps/wpcom-block-editor/dist`.
 * @param url     Requested URL, e.g. `https://widgets.wp.com/wpcom-block-editor/default.editor.min.js?ver=1`.
 */
export function resolveWpcomBlockEditorFile( distDir: string, url: string ): string | undefined {
	const { pathname } = new URL( url );
	let relative: string;
	try {
		relative = decodeURIComponent( pathname.replace( /^\/wpcom-block-editor\//, '' ) );
	} catch {
		return undefined;
	}

	// An encoded `../` survives URL parsing, so keep the result inside the build.
	const file = path.resolve( distDir, relative );
	if ( ! file.startsWith( distDir + path.sep ) ) {
		return undefined;
	}
	return fs.statSync( file, { throwIfNoEntry: false } )?.isFile() ? file : undefined;
}

/**
 * Answers every widgets.wp.com/wpcom-block-editor request in the context from a local
 * build, so a run tests that build instead of the one in production. Each answer is
 * logged, which is how a build log shows the branch's files were the ones loaded.
 *
 * A file the build lacks still loads from widgets.wp.com, and says so in the log.
 *
 * Each file served is also recorded in `recordDir`, one file per worker, so the run
 * can tell afterwards whether it tested the build at all: see
 * `readWpcomBlockEditorFilesServed`.
 *
 * Returns the teardown for the route.
 */
export async function serveWpcomBlockEditorBuild(
	context: BrowserContext,
	distDir: string,
	recordDir: string
): Promise< () => Promise< void > > {
	const serve = async ( route: Route ) => {
		const url = route.request().url();
		const file = resolveWpcomBlockEditorFile( distDir, url );
		if ( ! file ) {
			console.log(
				`[wpcom-block-editor] Not in the local build, loading from production: ${ url }`
			);
			return route.fallback();
		}

		const name = path.relative( distDir, file );
		console.log( `[wpcom-block-editor] Served from the local build: ${ url } => ${ name }` );
		fs.mkdirSync( recordDir, { recursive: true } );
		fs.appendFileSync( path.join( recordDir, `served-${ process.pid }.log` ), `${ name }\n` );
		// The content type comes from the file extension.
		await route.fulfill( { path: file, headers: { 'Access-Control-Allow-Origin': '*' } } );
	};
	await context.route( WPCOM_BLOCK_EDITOR_URL, serve );

	return async () => {
		await context.unroute( WPCOM_BLOCK_EDITOR_URL, serve ).catch( () => {} );
	};
}

/**
 * Lists the build files every worker served, each once and sorted, from the records
 * `serveWpcomBlockEditorBuild` left in `recordDir`.
 */
export function readWpcomBlockEditorFilesServed( recordDir: string ): string[] {
	if ( ! fs.existsSync( recordDir ) ) {
		return [];
	}

	const names = fs
		.readdirSync( recordDir )
		.filter( ( file ) => file.endsWith( '.log' ) )
		.flatMap( ( file ) => fs.readFileSync( path.join( recordDir, file ), 'utf8' ).split( '\n' ) )
		.filter( Boolean );
	return [ ...new Set( names ) ].sort();
}
