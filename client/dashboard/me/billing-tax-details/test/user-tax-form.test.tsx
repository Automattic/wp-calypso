/**
 * @vitest-environment jsdom
 */

import { countryListQuery, geoLocationQuery, userTaxDetailsQuery } from '@automattic/api-queries';
import { QueryClient } from '@tanstack/react-query';
import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import nock from 'nock';
import Snackbars from '../../../app/snackbars';
import { render } from '../../../test-utils';
import UserTaxForm from '../user-tax-form';

function renderForm() {
	const queryClient = new QueryClient( { defaultOptions: { queries: { retry: false } } } );
	queryClient.setQueryData( countryListQuery().queryKey, [
		{
			code: 'GB',
			name: 'United Kingdom',
			tax_name: 'VAT',
			vat_supported: true,
			tax_country_codes: [ 'GB' ],
		},
	] );
	queryClient.setQueryData( geoLocationQuery().queryKey, {
		city: 'London',
		country_short: 'GB',
		country_long: 'United Kingdom',
		latitude: '51.5',
		longitude: '-0.1',
		region: 'England',
	} );
	queryClient.setQueryData( userTaxDetailsQuery().queryKey, {
		country: 'GB',
		id: '123456789',
		name: 'Example Ltd',
		address: '1 Example Street',
	} );
	render(
		<>
			<UserTaxForm />
			<Snackbars />
		</>,
		{ queryClient }
	);
}

describe( '<UserTaxForm>', () => {
	test( 'replaces its last notice instead of stacking another', async () => {
		nock( 'https://public-api.wordpress.com' )
			.post( '/rest/v1.1/me/vat-info' )
			.reply( 400, { error: 'validation_failed', message: 'Your VAT ID is not valid.' } );
		nock( 'https://public-api.wordpress.com' )
			.post( '/rest/v1.1/me/vat-info' )
			.reply( 200, { country: 'GB', id: '123456789' } );
		renderForm();

		const save = await screen.findByRole( 'button', { name: 'Save' } );
		await userEvent.click( save );

		const dismiss = { name: 'Dismiss this notice' };
		expect( await screen.findByRole( 'button', dismiss ) ).toHaveTextContent(
			'Your VAT ID is not valid.'
		);

		await userEvent.click( save );

		await waitFor( () =>
			expect( screen.getByRole( 'button', dismiss ) ).toHaveTextContent(
				'Your VAT details have been updated!'
			)
		);
		expect( screen.getAllByRole( 'button', dismiss ) ).toHaveLength( 1 );
	} );
} );
