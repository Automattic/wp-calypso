/**
 * @vitest-environment jsdom
 */
import { browserLocation } from '@automattic/calypso-url';
import { render } from '@testing-library/react';
import { vi } from 'vitest';
import ReauthRequired from '../component';

const mockListeners = [];

vi.mock( 'calypso/lib/two-step-authorization', () =>
	( ( m ) => ( { ...m, default: m } ) )( {
		on: ( event, listener ) => mockListeners.push( listener ),
		off: () => {},
		isReauthRequired: () => false,
	} )
);
vi.mock( 'calypso/lib/logstash', () => ( {
	logToLogstash: vi.fn( () => Promise.resolve() ),
} ) );
vi.mock( 'calypso/me/reauth-required', () => ( { default: () => null } ) );
vi.mock( 'calypso/components/data/document-head', () => ( { default: () => null } ) );

describe( 'ReauthRequired', () => {
	beforeEach( () => {
		mockListeners.length = 0;
		vi.spyOn( console, 'warn' ).mockImplementation( () => {} );
		vi.spyOn( browserLocation, 'assign' ).mockImplementation( () => {} );
	} );

	afterEach( () => {
		vi.restoreAllMocks();
		jsdom.reconfigure( { url: 'https://example.com/' } );
	} );

	function completeReauth( redirectTo ) {
		jsdom.reconfigure( {
			url: `https://wordpress.com/me/reauth-required?redirect_to=${ encodeURIComponent(
				redirectTo
			) }`,
		} );
		render( <ReauthRequired /> );
		mockListeners.forEach( ( listener ) => listener() );
		return browserLocation.assign.mock.calls;
	}

	it.each( [
		[ '/me/security', 'https://wordpress.com/me/security' ],
		[ 'https://wordpress.com/sites', 'https://wordpress.com/sites' ],
		[ 'https://my.wordpress.com/sites', 'https://my.wordpress.com/sites' ],
	] )( 'redirects to trusted destination %s', ( redirectTo, expected ) => {
		expect( completeReauth( redirectTo ) ).toEqual( [ [ expected ] ] );
	} );

	it.each( [ '//evil.com', '/\\evil.com', 'https://evil.com', 'javascript:alert(1)' ] )(
		'does not redirect to untrusted destination %s',
		( redirectTo ) => {
			expect( completeReauth( redirectTo ) ).toEqual( [] );
		}
	);
} );
