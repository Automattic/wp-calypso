const path = require( 'path' );
// The server and the build tools run from the repo root, which holds `config/`, `public/` and `build/`.
const repoRoot = process.cwd();
const configPath = path.resolve( repoRoot, 'config' );
try {
	process.loadEnvFile( path.resolve( repoRoot, '.env' ) );
} catch {
	// `.env` is optional, and a sandbox can block reading it.
}
const { default: createConfig, resolveTemplates } = require( '@automattic/create-calypso-config' );
const { getWorktreePort } = require( './default-port' );
const parser = require( './parser' );

const { serverData, clientData } = parser( configPath, {
	env: process.env.CALYPSO_ENV || process.env.NODE_ENV || 'development',
	enabledFeatures: process.env.ENABLE_FEATURES,
	disabledFeatures: process.env.DISABLE_FEATURES,
	defaultPort: getWorktreePort( repoRoot ),
} );

module.exports = createConfig( serverData );
module.exports.clientData = resolveTemplates( clientData );
module.exports.serverEnvId = clientData.env_id;
// Mirrors `optionalConfig` from `@automattic/calypso-config`, which this module replaces on the server.
module.exports.optionalConfig = ( key ) =>
	key in serverData ? module.exports( key ) : undefined;
