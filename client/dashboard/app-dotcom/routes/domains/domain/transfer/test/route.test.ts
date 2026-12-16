/**
 * @vitest-environment jsdom
 */

import { DomainSubtype, DomainTransferStatus } from '@automattic/api-core';
import { screen, waitFor } from '@testing-library/react';
import nock from 'nock';
import {
	mockDomain,
	mockMailboxAccounts,
	mockSite,
	renderRoute,
	testDomain,
} from '../../../../../../test-utils/render-route';
import '..';
import '../..';
import '../../domain-transfer-setup';
import type { Domain } from '@automattic/api-core';

describe( '/domains/$domainName/transfer', () => {
	test( 'renders', async () => {
		mockDomain();
		nock( 'https://public-api.wordpress.com' )
			.get( `/rest/v1.1/domains/${ testDomain.domain }/whois` )
			.query( true )
			.reply( 200, [] );

		renderRoute( `/domains/${ testDomain.domain }/transfer` );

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
				.get( `/rest/v1.3/domains/${ testDomain.domain }/is-available` )
				.query( true )
				.reply( 200, {} );
			nock( 'https://public-api.wordpress.com' )
				.get( `/rest/v1.1/domains/${ testDomain.domain }/inbound-transfer-status` )
				.query( true )
				.reply( 200, {} );

			const { router } = renderRoute(
				`/domains/${ testDomain.domain }/transfer?back_to=site-domains`
			);

			await waitFor( () =>
				expect( router.state.location.pathname ).toBe(
					`/domains/${ testDomain.domain }/domain-transfer-setup`
				)
			);
			expect( router.state.location.search ).toEqual( { back_to: 'site-domains' } );
			expect(
				await screen.findByRole( 'heading', { name: 'Domain name transfer setup' } )
			).toBeVisible();
		} );

		test( 'to the domain overview once the transfer is complete', async () => {
			mockTransfer( DomainTransferStatus.COMPLETED );
			mockMailboxAccounts();
			nock( 'https://public-api.wordpress.com' )
				.get( `/wpcom/v2/domains/diagnostics/${ testDomain.domain }/` )
				.query( true )
				.reply( 200, {} );

			const { router } = renderRoute(
				`/domains/${ testDomain.domain }/transfer?back_to=site-domains`
			);

			await waitFor( () =>
				expect( router.state.location.pathname ).toBe( `/domains/${ testDomain.domain }` )
			);
			expect( router.state.location.search ).toEqual( { back_to: 'site-domains' } );
			expect( await screen.findByRole( 'heading', { level: 1 } ) ).toHaveTextContent(
				testDomain.domain
			);
		} );
	} );
} );
