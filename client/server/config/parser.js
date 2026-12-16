/*
 * WARNING: ES5 code only here. Used by un-transpiled script!
 */

const fs = require( 'fs' );
const path = require( 'path' );
const debug = require( 'debug' )( 'config' );

function getDataFromFile( file ) {
	let fileData = {};

	if ( fs.existsSync( file ) ) {
		debug( 'getting data from config file: %o', file );
		fileData = JSON.parse( fs.readFileSync( file, 'utf8' ) );
	} else {
		debug( 'skipping config file; not found: %o', file );
	}

	return fileData;
}

module.exports = function ( configPath, defaultOpts ) {
	const opts = Object.assign(
		{
			env: 'development',
		},
		defaultOpts
	);
	const data = {};
	const configFiles = [
		path.resolve( configPath, '_shared.json' ),
		path.resolve( configPath, opts.env + '.json' ),
		path.resolve( configPath, opts.env + '.local.json' ),
	];
	const realSecretsPath = path.resolve( configPath, 'secrets.json' );
	const emptySecretsPath = path.resolve( configPath, 'empty-secrets.json' );
	const secretsPath = fs.existsSync( realSecretsPath ) ? realSecretsPath : emptySecretsPath;
	const enabledFeatures = [ opts.enabledFeatures, process.env.ACTIVE_FEATURE_FLAGS ]
		.filter( Boolean )
		.flatMap( ( list ) => list.split( ',' ) );
	const disabledFeatures = opts.disabledFeatures ? opts.disabledFeatures.split( ',' ) : [];

	configFiles.forEach( function ( file ) {
		for ( const [ key, value ] of Object.entries( getDataFromFile( file ) ) ) {
			// Never assign through `__proto__`; a direct write would invoke the
			// prototype setter instead of setting an own property.
			if ( key === '__proto__' ) {
				continue;
			}
			// merge the objects in `features` field, and do a simple assignment for other fields
			data[ key ] = key === 'features' ? { ...data[ key ], ...value } : value;
		}
	} );

	if ( data.hasOwnProperty( 'features' ) ) {
		enabledFeatures.forEach( function ( feature ) {
			data.features[ feature ] = true;
			debug( 'overriding feature %s to true', feature );
		} );
		disabledFeatures.forEach( function ( feature ) {
			data.features[ feature ] = false;
			debug( 'overriding feature %s to false', feature );
		} );
	}

	// `protocol`, `hostname` and `port` config values can be overridden by env variables
	data.protocol = process.env.PROTOCOL || data.protocol;
	data.hostname = process.env.HOST || data.hostname;
	data.port = process.env.PORT || opts.defaultPort || data.port;

	const serverData = Object.assign( {}, data, getDataFromFile( secretsPath ) );
	const clientData = Object.assign( {}, data );

	// Optionally override API secrets with env values, only for server data
	serverData.wpcom_calypso_rest_api_key =
		process.env.WPCOM_CALYPSO_REST_API_KEY ?? serverData.wpcom_calypso_rest_api_key;
	serverData.wpcom_calypso_support_session_rest_api_key =
		process.env.WPCOM_CALYPSO_SUPPORT_SESSION_REST_API_KEY ??
		serverData.wpcom_calypso_support_session_rest_api_key;

	if (
		data.features &&
		data.features[ 'wpcom-user-bootstrap' ] &&
		! serverData.wpcom_calypso_rest_api_key
	) {
		console.error(
			'Disabling server-side user-bootstrapping because of missing wpcom_calypso_rest_api_key'
		);
		serverData.features[ 'wpcom-user-bootstrap' ] = false;
		clientData.features[ 'wpcom-user-bootstrap' ] = false;
	}

	return { serverData, clientData };
};
