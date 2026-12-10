/**
 * @vitest-environment jsdom
 */
import { screen } from '@testing-library/react';
import nock from 'nock';
import { render } from '../../../../../../test-utils';
import PaymentMethods from '../index';
import type { StoredPaymentMethod } from '@automattic/api-core';

// Hosts that scope the billing screens to a site have no `me` section of their own.

const API = 'https://public-api.wordpress.com';

function mockPaymentMethods( paymentMethods: StoredPaymentMethod[] ) {
	nock( API ).get( '/rest/v1.2/me/payment-methods' ).query( true ).reply( 200, paymentMethods );
}

describe( '<PaymentMethods>', () => {
	test( 'leaves Active upgrades out on a host with no account section', async () => {
		mockPaymentMethods( [] );
		render( <PaymentMethods /> );

		await screen.findByRole( 'heading', { name: 'Add your first payment method' } );
		expect( screen.getByRole( 'button', { name: 'Add payment method' } ) ).toBeVisible();
		expect(
			screen.queryByRole( 'link', { name: 'View active upgrades' } )
		).not.toBeInTheDocument();
	} );

	test( 'does not show an empty state when the payment methods fail to load', async () => {
		nock( API )
			.get( '/rest/v1.2/me/payment-methods' )
			.query( true )
			.reply( 500, { error: 'server_error' } );
		render( <PaymentMethods /> );

		expect( await screen.findByText( 'No results' ) ).toBeVisible();
		expect( screen.getByRole( 'button', { name: 'Add payment method' } ) ).toBeVisible();
		expect( screen.queryByRole( 'heading', { level: 2 } ) ).not.toBeInTheDocument();
	} );
} );
