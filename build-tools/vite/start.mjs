/**
 * Starts the Calypso server with the client served by Vite, in one process, for the config env
 * given as the argument: `yarn start:vite` (`development`), `yarn start-dashboard:vite`
 * (`dashboard-development`), `yarn start-jetpack-cloud:vite` (`jetpack-cloud-development`) and
 * `yarn start-a8c-for-agencies:vite` (`a8c-for-agencies-development`).
 * It serves what the webpack scripts of the same names do, and builds the server with Vite.
 */
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import { root } from './base.mjs';
import { entriesByEnv } from './dev.mjs';

const calypsoEnv = process.argv[ 2 ];
if ( ! entriesByEnv[ calypsoEnv ] ) {
	console.error(
		`Usage: node build-tools/vite/start.mjs <${ Object.keys( entriesByEnv ).join( '|' ) }>`
	);
	process.exit( 1 );
}
process.env.CALYPSO_ENV = calypsoEnv;
process.env.NODE_ENV ??= 'development';
process.env.BROWSERSLIST_ENV ??= 'evergreen';
process.env.CALYPSO_BUNDLER = 'vite';

function run( command, args ) {
	const { status } = spawnSync( command, args, { cwd: root, stdio: 'inherit' } );
	if ( status !== 0 ) {
		process.exit( status ?? 1 );
	}
}

/**
 * Counts this start in the `calypso-vite-start` stats group, by config env, to show how much the
 * Vite scripts are used. The request names nothing but the config env, and never holds up or fails
 * the start.
 */
function bumpUsageStat() {
	if ( process.env.CI || process.env.DO_NOT_TRACK === '1' ) {
		return;
	}
	const url = `https://pixel.wp.com/g.gif?v=wpcom-no-pv&x_calypso-vite-start=${ calypsoEnv }&t=${ Math.random() }`;
	fetch( url, { signal: AbortSignal.timeout( 5000 ) } )
		.then( ( res ) => res.body?.cancel() )
		.catch( () => {} );
}

run( process.execPath, [ 'bin/check-node-version.js' ] );

// Builds the workspace packages unless they're built already.
if (
	process.env.SKIP_CALYPSO_PACKAGE_BUILDS !== 'true' &&
	! fs.existsSync( path.join( root, 'packages/create-calypso-config/dist' ) )
) {
	console.log( 'Building packages...' );
	run( 'yarn', [
		'workspaces',
		'foreach',
		'--all',
		'--parallel',
		'--topological',
		'run',
		'prepare',
	] );
}

if ( ! fs.existsSync( path.join( root, 'public' ) ) ) {
	run( 'yarn', [ 'run', 'build-static' ] );
}

const started = performance.now();
const { build } = await import( 'vite' );
const { devServerBuildConfig } = await import( './server.mjs' );
await build( devServerBuildConfig() );
console.log( `Built the server with Vite in ${ Math.round( performance.now() - started ) }ms.` );

createRequire( import.meta.url )( path.join( root, 'build/server-vite.cjs' ) );
bumpUsageStat();
