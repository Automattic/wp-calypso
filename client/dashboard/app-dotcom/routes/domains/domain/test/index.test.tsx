/**
 * @vitest-environment jsdom
 */
import { DomainSubtype, type Domain, type Purchase } from '@automattic/api-core';
import { domainQuery, purchaseQuery, siteByIdQuery } from '@automattic/api-queries';
import { QueryClient } from '@tanstack/react-query';
import { screen } from '@testing-library/react';
import nock from 'nock';
import { vi } from 'vitest';
import DomainOverviewScreen from '..';
import { render } from '../../../../../test-utils';

vi.mock( '../route', async () => ( {
	...( await vi.importActual< typeof import( '../route' ) >( '../route' ) ),
	domainRoute: {
		useParams: () => ( { domainName: 'example.com' } ),
	},
} ) );

function renderOverview(
	customDomain: Partial< Domain > = {},
	customPurchase: Partial< Purchase > = {}
) {
	const domain = {
		domain: 'example.com',
		blog_id: 123,
		primary_domain: true,
		registration_date: '2020-01-15T12:00:00+00:00',
		auto_renewing: true,
		auto_renewal_date: '2030-07-15T12:00:00+00:00',
		expiry: '2030-06-15T12:00:00+00:00',
		subscription_id: '456',
		current_user_is_owner: true,
		subtype: { id: DomainSubtype.DOMAIN_REGISTRATION, label: 'Domain Registration' },
		...customDomain,
	} as Domain;
	const queryClient = new QueryClient( {
		defaultOptions: { queries: { retry: false, staleTime: Infinity } },
	} );
	queryClient.setQueryData( domainQuery( domain.domain ).queryKey, domain );
	queryClient.setQueryData( siteByIdQuery( domain.blog_id ).queryKey, {
		name: 'My site',
		slug: 'example.wordpress.com',
		site_migration: {},
	} as never );
	queryClient.setQueryData( purchaseQuery( 456 ).queryKey, {
		ID: 456,
		price_integer: 1500,
		currency_code: 'USD',
		can_explicit_renew: false,
		is_renewable: false,
		...customPurchase,
	} as Purchase );
	nock( 'https://public-api.wordpress.com' )
		.get( '/wpcom/v2/sites/123/emails/accounts/example.com/mailboxes' )
		.query( true )
		.reply( 200, { accounts: [] } );
	nock( 'https://public-api.wordpress.com' )
		.get( '/rest/v1.1/domains/example.com/email' )
		.query( true )
		.reply( 200, { forwards: [], max_forwards: 100 } );
	nock( 'https://public-api.wordpress.com' )
		.get( '/wpcom/v2/domains/diagnostics/example.com/' )
		.query( true )
		.reply( 200, {} );

	return render( <DomainOverviewScreen />, { queryClient } );
}

describe( '<DomainOverviewScreen>', () => {
	test.each( [
		[ 'Registered on January 15, 2020 · Renews on July 15, 2030', {} ],
		[ 'Registered on January 15, 2020 · Expires on June 15, 2030', { auto_renewing: false } ],
		[ 'Registered on January 15, 2020 · Expired on June 15, 2030', { expired: true } ],
	] )( 'says "%s"', async ( text, customDomain ) => {
		renderOverview( customDomain );

		expect( await screen.findByText( text ) ).toBeVisible();
	} );

	test.each( [
		[ 'can_explicit_renew', { can_explicit_renew: true } ],
		[ 'is_renewable', { is_renewable: true } ],
	] )( 'offers Renew to the owner with %s', async ( _, customPurchase ) => {
		renderOverview( {}, customPurchase );

		expect( await screen.findByRole( 'link', { name: /Renew now/ } ) ).toBeVisible();
	} );

	test( 'links back to the domains list from the breadcrumb', async () => {
		renderOverview();

		expect( await screen.findByRole( 'link', { name: 'Domains' } ) ).toHaveAttribute(
			'href',
			'/domains'
		);
	} );

	test( 'shows an SSL problem in the header without opening advanced settings', async () => {
		renderOverview( { ssl_status: 'inactive', points_to_wpcom: true } );

		expect( await screen.findByText( 'SSL disabled' ) ).toBeVisible();
	} );

	test( 'shows the domain suspension notice above the payment method notice', async () => {
		renderOverview(
			{ is_pending_icann_verification: true, is_icann_verification_suspended: true },
			{ is_auto_renew_enabled: true, expiry_status: 'expiring' }
		);

		const suspended = await screen.findByText( 'Domain name suspended' );
		const paymentMethod = await screen.findByText( 'Add a payment method' );

		expect(
			suspended.compareDocumentPosition( paymentMethod ) & Node.DOCUMENT_POSITION_FOLLOWING
		).toBeTruthy();
	} );
} );
