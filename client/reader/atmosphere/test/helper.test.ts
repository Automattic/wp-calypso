import { getAtmosphereNetworkLabel } from '../helper';

describe( 'getAtmosphereNetworkLabel', () => {
	it.each( [
		[ 'bsky.social' ],
		[ 'morel.us-east.host.bsky.network' ],
		[ ' Morel.US-East.Host.Bsky.Network ' ],
		[ '' ],
		[ '   ' ],
		[ null ],
		[ undefined ],
	] )( 'returns Bluesky for %j', ( pdsHostname ) => {
		expect( getAtmosphereNetworkLabel( pdsHostname ) ).toBe( 'Bluesky' );
	} );

	it.each( [
		[ 'pds.example.com' ],
		[ 'bsky.social.example.com' ],
		[ 'notbsky.network' ],
		[ 'alice.bsky.social' ],
	] )( 'returns ATmosphere for %j', ( pdsHostname ) => {
		expect( getAtmosphereNetworkLabel( pdsHostname ) ).toBe( 'ATmosphere' );
	} );
} );
