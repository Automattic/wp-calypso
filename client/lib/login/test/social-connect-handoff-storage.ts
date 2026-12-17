/**
 * @vitest-environment jsdom
 */
import {
	storeSocialConnectHandoff,
	takeSocialConnectHandoff,
} from '../social-connect-handoff-storage';

describe( 'social connect handoff', () => {
	beforeEach( () => {
		window.sessionStorage.clear();
	} );

	it( 'returns nothing when no handoff was stored', () => {
		expect( takeSocialConnectHandoff() ).toBeNull();
	} );

	it( 'returns a stored handoff only once', () => {
		const handoff = {
			email: 'user@example.com',
			service: 'google',
			access_token: 'access',
			id_token: 'id',
		};
		storeSocialConnectHandoff( handoff );

		expect( takeSocialConnectHandoff() ).toEqual( handoff );
		expect( takeSocialConnectHandoff() ).toBeNull();
	} );

	it.each( [ 'not json', '"text"', '{"email":"user@example.com","service":"google"}' ] )(
		'ignores and removes the unusable value %s',
		( value ) => {
			window.sessionStorage.setItem( 'social_connect_handoff', value );

			expect( takeSocialConnectHandoff() ).toBeNull();
			expect( window.sessionStorage.getItem( 'social_connect_handoff' ) ).toBeNull();
		}
	);
} );
