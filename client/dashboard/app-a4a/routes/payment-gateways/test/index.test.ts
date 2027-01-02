/**
 * @vitest-environment jsdom
 */

import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import nock from 'nock';
import {
	mockAgency,
	mockLicenses,
	renderRoute,
	testAgency,
} from '../../../../test-utils/render-route';
import '..';
import '../../layout';
// Loaded lazily; importing it here keeps its first load out of the `findByRole` timeout.
import '../../../../agency/payment-gateways/components/landing';

const API = 'https://public-api.wordpress.com';

const WOO_STORE = { id: 1, blog_id: 1, url: 'https://woo.example.com', state: 'active' };
const STRIPE_STORE = { id: 2, blog_id: 2, url: 'https://stripe.example.com', state: 'active' };

function mockGatewaySites( {
	wooPayments = [],
	stripe = [],
}: {
	wooPayments?: ( typeof WOO_STORE )[];
	stripe?: ( typeof STRIPE_STORE )[];
} ) {
	mockLicenses();
	const isFor = ( plugin: string ) => ( query: object ) =>
		JSON.stringify( query ).includes( plugin );
	const sites = () => nock( API ).persist().get( `/wpcom/v2/agency/${ testAgency.id }/sites` );
	sites().query( isFor( 'woocommerce-payments' ) ).reply( 200, wooPayments );
	sites().query( isFor( 'woocommerce-gateway-stripe' ) ).reply( 200, stripe );

	nock( API )
		.persist()
		.get( /\/rest\/v1\.1\/jetpack-blogs\/\d+\/test-connection/ )
		.query( true )
		.reply( 200, { connected: true } );
	nock( API )
		.persist()
		.get( `/wpcom/v2/agency/${ testAgency.id }/tipalti` )
		.query( true )
		.reply( 200, { Status: 'Active', IsPayable: true, PayableReason: [] } );
	nock( API )
		.persist()
		.get( `/wpcom/v2/agency/${ testAgency.id }/woocommerce/woopayments` )
		.query( true )
		.reply( 200, {
			status: 'success',
			data: {
				total: { payout: 50, tpv: 100000, transactions: 12, sites: { 1: { payout: 50 } } },
				commission_eligible_sites: [ 1 ],
			},
		} );
}

function mockManagedSites() {
	const sites = [
		{ a4a_site_id: 1, blog_id: 1, url: 'woo.example.com' },
		{ a4a_site_id: 2, blog_id: 2, url: 'stripe.example.com' },
		{ a4a_site_id: 3, blog_id: 3, url: 'new.example.com' },
	];
	nock( API )
		.persist()
		.get( '/wpcom/v2/jetpack-agency/sites' )
		.query( true )
		.reply( 200, { sites, total: sites.length } );
}

const rowOf = async ( site: string ) =>
	( await screen.findByText( site ) ).closest( 'tr' ) as HTMLTableRowElement;

describe( '<PaymentGatewaysScreen>', () => {
	test( 'shows the landing page until a store has a gateway', async () => {
		mockGatewaySites( {} );

		renderRoute( '/payment-gateways', { app: 'a4a' } );

		expect(
			await screen.findByRole( 'heading', { name: 'Earn on every payment your clients take' } )
		).toBeVisible();
		expect( screen.getByRole( 'button', { name: 'Add WooPayments to site' } ) ).toBeVisible();
		expect( screen.getByRole( 'button', { name: 'Add Stripe to site' } ) ).toBeVisible();
	} );

	test( 'lists the stores of both gateways, and shows which one each store uses', async () => {
		mockGatewaySites( { wooPayments: [ WOO_STORE ], stripe: [ STRIPE_STORE ] } );

		renderRoute( '/payment-gateways', { app: 'a4a' } );

		expect( within( await rowOf( 'woo.example.com' ) ).getByText( 'WooPayments' ) ).toBeVisible();
		expect( within( await rowOf( 'stripe.example.com' ) ).getByText( 'Stripe' ) ).toBeVisible();
	} );

	test( 'lists a store that uses both gateways once for each', async () => {
		mockGatewaySites( { wooPayments: [ WOO_STORE ], stripe: [ WOO_STORE ] } );

		renderRoute( '/payment-gateways', { app: 'a4a' } );

		expect( await screen.findAllByText( 'woo.example.com' ) ).toHaveLength( 2 );
	} );

	test( 'adds Stripe to a site, and warns about a store that has WooPayments', async () => {
		const user = userEvent.setup();
		mockGatewaySites( { wooPayments: [ WOO_STORE ], stripe: [ STRIPE_STORE ] } );
		mockAgency( { ...testAgency, approval_status: 'approved' } );
		mockManagedSites();
		renderRoute( '/payment-gateways', { app: 'a4a' } );

		await user.click(
			await screen.findByRole( 'button', { name: 'Add payment gateway to site' } )
		);
		await user.click( screen.getByRole( 'radio', { name: /Stripe/ } ) );
		await user.click( screen.getByRole( 'button', { name: 'Choose a site' } ) );

		const picker = within(
			screen.getByRole( 'dialog', { name: 'Which site would you like to add Stripe to?' } )
		);
		expect( await picker.findByRole( 'radio', { name: 'new.example.com' } ) ).toBeVisible();
		expect( picker.queryByRole( 'radio', { name: 'stripe.example.com' } ) ).not.toBeInTheDocument();

		await user.click( picker.getByRole( 'radio', { name: 'woo.example.com' } ) );
		expect( picker.getByText( 'This store already has WooPayments.' ) ).toBeVisible();

		await user.click( picker.getByRole( 'radio', { name: 'new.example.com' } ) );
		expect( picker.queryByText( 'This store already has WooPayments.' ) ).not.toBeInTheDocument();
		expect( picker.getByRole( 'button', { name: 'Add Stripe to selected site' } ) ).toBeEnabled();
	} );
} );
