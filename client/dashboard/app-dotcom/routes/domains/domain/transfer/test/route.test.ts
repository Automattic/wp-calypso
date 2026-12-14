/**
 * @vitest-environment jsdom
 */

import { DomainSubtype, DomainTransferStatus } from '@automattic/api-core';
import { screen, waitFor } from '@testing-library/react';
import nock from 'nock';
import {
	mockPreferences,
	mockDomain,
	mockSite,
	renderRoute,
	testDomain,
	testSite,
} from '../../../../../../test-utils/render-route';
import '..';
import '../..';
import '../../domain-transfer-setup';
import type { Domain } from '@automattic/api-core';

describe( '/domains/$domainName/transfer', () => {
	beforeEach( () => {
		mockPreferences();
	} );

	test( 'renders', async () => {
		mockDomain();
		nock( 'https://public-api.wordpress.com' )
			.get( '/rest/v1.1/domains/example.com/whois' )
			.query( true )
			.reply( 200, [] );

		renderRoute( '/domains/example.com/transfer' );

		expect( await screen.findByRole( 'heading', { name: 'Transfer' } ) ).toBeVisible();
	} );

	describe( 'with an inbound transfer, keeps `back_to` when it redirects', () => {
		beforeEach( () => {
			mockSite();
		} );

		function mockTransfer( transferStatus: DomainTransferStatus ) {
			mockDomain( {
				...testDomain,
				subtype: { id: DomainSubtype.DOMAIN_TRANSFER, label: 'Domain Transfer' },
				transfer_status: transferStatus,
			} as Domain );
		}

		test( 'to /domain-transfer-setup while the transfer is waiting to start', async () => {
			mockTransfer( DomainTransferStatus.PENDING_START );
			nock( 'https://public-api.wordpress.com' )
				.get( '/rest/v1.3/domains/example.com/is-available' )
				.query( true )
				.reply( 200, {} );
			nock( 'https://public-api.wordpress.com' )
				.get( '/rest/v1.1/domains/example.com/inbound-transfer-status' )
				.query( true )
				.reply( 200, {} );

			const { router } = renderRoute( '/domains/example.com/transfer?back_to=site-domains' );

			expect(
				await screen.findByRole( 'heading', { name: 'Domain name transfer setup' } )
			).toBeVisible();
			expect( router.state.location.pathname ).toBe( '/domains/example.com/domain-transfer-setup' );
			expect( router.state.location.search ).toEqual( { back_to: 'site-domains' } );
		} );

		test( 'to the domain overview once the transfer is complete', async () => {
			mockTransfer( DomainTransferStatus.COMPLETED );
			nock( 'https://public-api.wordpress.com' )
				.get( `/wpcom/v2/sites/${ testSite.ID }/emails/accounts/example.com/mailboxes` )
				.query( true )
				.reply( 200, { accounts: [] } );
			nock( 'https://public-api.wordpress.com' )
				.get( '/wpcom/v2/domains/diagnostics/example.com/' )
				.query( true )
				.reply( 200, {} );

			const { router } = renderRoute( '/domains/example.com/transfer?back_to=site-domains' );

			await waitFor( () =>
				expect( router.state.location.pathname ).toBe( '/domains/example.com' )
			);
			expect( router.state.location.search ).toEqual( { back_to: 'site-domains' } );
			expect( await screen.findByRole( 'heading', { level: 1 } ) ).toHaveTextContent(
				'example.com'
			);
		} );
	} );
} );
