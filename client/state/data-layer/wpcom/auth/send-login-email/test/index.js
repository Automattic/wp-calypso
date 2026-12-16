/** @vitest-environment jsdom */
import { wasLinkRequested } from 'calypso/state/login/magic-login/requested-links';
import { onSuccess, sendLoginEmail } from '../';

describe( 'send-login-email remembered links', () => {
	const email = 'user@example.com';

	beforeEach( () => {
		window.localStorage.clear();
	} );

	it( 'remembers a link once it is sent, not when it is requested', () => {
		sendLoginEmail( { email, tokenType: 'link' } );
		expect( wasLinkRequested( email ) ).toBe( false );

		onSuccess( { email, tokenType: 'link' } );
		expect( wasLinkRequested( email ) ).toBe( true );
	} );

	it( 'does not remember a code request', () => {
		onSuccess( { email, tokenType: 'code' } );

		expect( wasLinkRequested( email ) ).toBe( false );
	} );
} );
