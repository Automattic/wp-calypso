/**
 * @vitest-environment jsdom
 */
import { screen, waitFor } from '@testing-library/react';
import nock from 'nock';
import UserVatDetails from '..';
import { render } from '../../../../../test-utils';
import type { Receipt } from '@automattic/api-core';

const CURRENT_TAX_DETAILS = {
	country: 'IE',
	id: 'IE9999999',
	name: 'Renamed Since The Purchase Ltd',
	address: '2 New Street, Dublin',
	can_user_edit: true,
};

function makeReceipt( overrides: Partial< Receipt > = {} ): Receipt {
	return {
		id: 1,
		...overrides,
	} as Receipt;
}

function mockCurrentTaxDetails() {
	nock( 'https://public-api.wordpress.com' )
		.persist()
		.get( '/rest/v1.1/me/vat-info' )
		.query( true )
		.reply( 200, CURRENT_TAX_DETAILS );
}

describe( '<UserVatDetails>', () => {
	test( 'shows the tax identity the receipt was issued under, not the current one', async () => {
		mockCurrentTaxDetails();
		render(
			<UserVatDetails
				receipt={ makeReceipt( {
					tax_customer_info: {
						country: 'IE',
						id: 'IE1234567',
						name: 'Original Trading Name Ltd',
						address: '1 Old Street, Dublin',
					},
				} ) }
			/>
		);

		expect( await screen.findByText( 'Original Trading Name Ltd' ) ).toBeVisible();
		expect( screen.getByText( '1 Old Street, Dublin' ) ).toBeVisible();
		expect( screen.getByText( 'VAT #: IE IE1234567' ) ).toBeVisible();
		expect( screen.queryByText( 'Renamed Since The Purchase Ltd' ) ).not.toBeInTheDocument();
	} );

	test( 'falls back to the current tax identity for a receipt served without one', async () => {
		mockCurrentTaxDetails();
		render( <UserVatDetails receipt={ makeReceipt() } /> );

		expect( await screen.findByText( 'Renamed Since The Purchase Ltd' ) ).toBeVisible();
		expect( screen.getByText( 'VAT #: IE IE9999999' ) ).toBeVisible();
	} );

	test( 'shows nothing for a receipt issued to a customer with no tax identity', async () => {
		nock( 'https://public-api.wordpress.com' )
			.persist()
			.get( '/rest/v1.1/me/vat-info' )
			.query( true )
			.reply( 200, { country: '', id: null, name: null, address: null, can_user_edit: true } );

		render(
			<UserVatDetails
				receipt={ makeReceipt( {
					tax_customer_info: { country: '', id: null, name: null, address: null },
				} ) }
			/>
		);

		await waitFor( () => {
			expect( screen.queryByText( 'VAT Details' ) ).not.toBeInTheDocument();
		} );
	} );
} );
