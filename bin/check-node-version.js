const semver = require( 'semver' );
const { engines } = require( '../package.json' );

if ( ! semver.satisfies( process.versions.node, engines.node ) ) {
	console.error(
		// No styleText: Node versions too old for Calypso may not have it.
		`Calypso needs Node ${ engines.node }, but this is Node ${ process.versions.node }. Run \`nvm use\` to switch to the version in .nvmrc.`
	);
	process.exit( 1 );
}
