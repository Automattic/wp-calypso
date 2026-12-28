const fs = require( 'fs' );
const path = require( 'path' );
// The server and the build tools run from the repo root, which holds `config/`, `public/` and `build/`.
const repoRoot = process.cwd();
const configPath = path.resolve( repoRoot, 'config' );
const envFile = path.resolve( repoRoot, '.env' );
if ( fs.existsSync( envFile ) ) {
	process.loadEnvFile( envFile );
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
