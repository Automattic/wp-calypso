/**
 * @vitest-environment jsdom
 */

import { isSupportSession } from '@automattic/calypso-support-session';
import { act, screen } from '@testing-library/react';
import nock from 'nock';
import { onTestFinished, vi } from 'vitest';
import {
	mockDomain,
	mockMailboxAccounts,
	mockSite,
	mockSmsCountryCodes,
	mockSupportedCountries,
	renderRoute,
	testDomain,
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
		mockDomain();
	} );

	test( 'renders', async () => {
		mockSmsCountryCodes();
		mockSupportedCountries();
		nock( 'https://public-api.wordpress.com' )
			.persist()
			.get( `/rest/v1.1/domains/${ testDomain.domain }/whois` )
			.query( true )
			.reply( 200, [
				{ type: 'registrant', fname: 'Test', lname: 'User', phone: '+1.5555550100' },
			] );
		nock( 'https://public-api.wordpress.com' )
			.get( /^\/rest\/v1.1\/domains\/supported-states\// )
			.query( true )
			.reply( 200, [] );
		nock( 'https://public-api.wordpress.com' )
			.post( '/rest/v1.1/me/domain-contact-information/validate' )
			.reply( 200, { success: true } );

		renderRoute( `/domains/${ testDomain.domain }/contact-info` );

		expect( await screen.findByRole( 'heading', { name: 'Contact details' } ) ).toBeVisible();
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
		mockMailboxAccounts();
		nock( 'https://public-api.wordpress.com' )
			.get( `/rest/v1.1/domains/${ testDomain.domain }/email` )
			.query( true )
			.reply( 200, { forwards: [], max_forwards: 100 } );
		nock( 'https://public-api.wordpress.com' )
			.get( `/wpcom/v2/domains/diagnostics/${ testDomain.domain }/` )
			.query( true )
			.reply( 200, {} );
		nock( 'https://public-api.wordpress.com' )
			.get( `/rest/v1.1/sites/all/domain/${ testDomain.domain }/redirects` )
			.query( true )
			.reply( 200, [] );

		const { router } = renderRoute( `/domains/${ testDomain.domain }`, {
			onCaughtError: vi.fn(),
		} );

		expect( await screen.findByRole( 'heading', { level: 1 } ) ).toHaveTextContent(
			testDomain.domain
		);

		await act( () =>
			router.navigate( {
				to: '/domains/$domainName/contact-info',
				params: { domainName: testDomain.domain },
			} )
		);

		expect(
			await screen.findByText( /Contact info cannot be managed in a support session/ )
		).toBeVisible();
	} );
} );
