import { getProtocolLabel } from '../types';

describe( 'getProtocolLabel', () => {
	it( 'names an ATmosphere connection after the network its PDS belongs to', () => {
		expect( getProtocolLabel( 'atmosphere' ) ).toBe( 'Bluesky' );
		expect( getProtocolLabel( 'atmosphere', 'morel.us-east.host.bsky.network' ) ).toBe( 'Bluesky' );
		expect( getProtocolLabel( 'atmosphere', 'pds.example.com' ) ).toBe( 'ATmosphere' );
	} );

	it( 'ignores the PDS host for the other protocols', () => {
		expect( getProtocolLabel( 'mastodon', 'pds.example.com' ) ).toBe( 'Mastodon' );
		expect( getProtocolLabel( 'fediverse', 'pds.example.com' ) ).toBe( 'Fediverse' );
	} );
} );
