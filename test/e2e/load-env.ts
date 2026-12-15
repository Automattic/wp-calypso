// This has to be done in a separate file so we can ensure the environment
// variables get loaded before `@automattic/calypso-e2e` is imported.
import { existsSync } from 'fs';
import { resolve } from 'path';
import { getWorktreePort } from '../../client/server/config/default-port';

const repoRoot = resolve( __dirname, '../..' );

const envFile = resolve( repoRoot, '.env' );
if ( existsSync( envFile ) ) {
	process.loadEnvFile( envFile );
}

// The local dev server of a linked git worktree listens on its own default port.
const worktreePort = getWorktreePort( repoRoot );
if ( ! process.env.PORT && worktreePort ) {
	process.env.PORT = String( worktreePort );
}
