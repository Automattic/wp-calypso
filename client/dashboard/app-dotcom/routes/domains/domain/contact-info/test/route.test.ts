/**
 * @vitest-environment jsdom
 */

import { isSupportSession } from '@automattic/calypso-support-session';
import { act, screen, waitFor } from '@testing-library/react';
import nock from 'nock';
import { onTestFinished, vi } from 'vitest';
import {
	mockPreferences,
	mockDomain,
	mockSite,
	renderRoute,
	testSite,
} from '../../../../../../test-utils/render-route';
import '..';
import '../error';
import '../..';
import '../../error';

vi.mock( '@automattic/calypso-support-session', async ( importOriginal ) => ( {
	...( await importOriginal< typeof import( '@automattic/calypso-support-session' ) >() ),
	isSupportSession: vi.fn( () => false ),
} ) );

describe( '/domains/$domainName/contact-info', () => {
	beforeEach( () => {
		mockPreferences();
		mockDomain();
	} );

	function mockContactInfo() {
		nock( 'https://public-api.wordpress.com' )
			.persist()
			.get( '/rest/v1.1/domains/example.com/whois' )
			.query( true )
			.reply( 200, [
				{ type: 'registrant', fname: 'Test', lname: 'User', phone: '+1.5555550100' },
			] );
		nock( 'https://public-api.wordpress.com' )
			.get( '/rest/v1.1/meta/sms-country-codes/' )
			.query( true )
			.reply( 200, [] );
		nock( 'https://public-api.wordpress.com' )
			.get( '/rest/v1.1/domains/supported-countries' )
			.query( true )
			.reply( 200, [] );
		nock( 'https://public-api.wordpress.com' )
			.get( /^\/rest\/v1.1\/domains\/supported-states\// )
			.query( true )
			.reply( 200, [] );
		return nock( 'https://public-api.wordpress.com' )
			.post( '/rest/v1.1/me/domain-contact-information/validate' )
			.reply( 200, { success: true } );
	}

	test( 'renders', async () => {
		vi.useFakeTimers( { shouldAdvanceTime: true } );
		onTestFinished( () => {
			vi.useRealTimers();
		} );
		const validation = mockContactInfo();
		renderRoute( '/domains/example.com/contact-info' );

		expect( await screen.findByRole( 'heading', { name: 'Contact details' } ) ).toBeVisible();

		// The form validates its initial data after a debounce.
		await act( () => vi.advanceTimersByTimeAsync( 1000 ) );
		await waitFor( () => expect( validation.isDone() ).toBe( true ) );
	} );

	test( 'is blocked in a support session when opened from the domain overview', async () => {
		vi.mocked( isSupportSession ).mockReturnValue( true );
		// The router always warns about a route that threw, except in production.
		const routerWarning = vi.spyOn( console, 'warn' ).mockImplementation( () => {} );
		onTestFinished( () => {
			vi.mocked( isSupportSession ).mockReturnValue( false );
			routerWarning.mockRestore();
		} );
		mockSite();
		nock( 'https://public-api.wordpress.com' )
			.get( `/wpcom/v2/sites/${ testSite.ID }/emails/accounts/example.com/mailboxes` )
			.query( true )
			.reply( 200, { accounts: [] } );
		nock( 'https://public-api.wordpress.com' )
			.get( '/wpcom/v2/domains/diagnostics/example.com/' )
			.query( true )
			.reply( 200, {} );

		const { router } = renderRoute( '/domains/example.com', { onCaughtError: vi.fn() } );
		expect( await screen.findByRole( 'heading', { level: 1 } ) ).toHaveTextContent( 'example.com' );

		await act( () =>
			router.navigate( {
				to: '/domains/$domainName/contact-info',
				params: { domainName: 'example.com' },
			} )
		);

		expect(
			await screen.findByText( /Contact info cannot be managed in a support session/ )
		).toBeVisible();
	} );
} );
