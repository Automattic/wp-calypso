/**
 * @vitest-environment jsdom
 */

import { checkoutTheme } from '@automattic/composite-checkout';
import { ThemeProvider } from '@emotion/react';
import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { vi } from 'vitest';
import { renderWithProvider } from 'calypso/test-helpers/testing-library';
import { ManagedContactDetailsFormFields } from '../managed-contact-details-form-fields';

const mockPhoneInput = vi.fn( () => null );
vi.mock( 'calypso/components/forms/form-phone-media-input', () => ( {
	default: ( props ) => mockPhoneInput( props ),
} ) );

const countriesList = [
	{ code: 'GB', name: 'United Kingdom', has_postal_codes: true },
	{ code: 'CA', name: 'Canada', has_postal_codes: true },
	{ code: 'US', name: 'United States', has_postal_codes: true },
];

function renderForm( contactDetails = {}, props = {} ) {
	const onContactDetailsChange = vi.fn();

	function Form() {
		const [ details, setDetails ] = useState( {
			...ManagedContactDetailsFormFields.defaultProps.contactDetails,
			countryCode: 'GB',
			email: 'test@example.com',
			...contactDetails,
		} );

		return (
			<ManagedContactDetailsFormFields
				contactDetails={ details }
				contactDetailsErrors={ {} }
				onContactDetailsChange={ ( updatedDetails ) => {
					onContactDetailsChange( updatedDetails );
					setDetails( updatedDetails );
				} }
				countryCode={ details.countryCode }
				countriesList={ countriesList }
				hasCountryStates={ false }
				userEmail="test@example.com"
				isUserEmailVerified
				translate={ ( text ) => text }
				{ ...props }
			/>
		);
	}

	renderWithProvider(
		<ThemeProvider theme={ checkoutTheme }>
			<Form />
		</ThemeProvider>
	);
	return { user: userEvent.setup(), onContactDetailsChange };
}

describe( 'ManagedContactDetailsFormFields', () => {
	describe( 'business link', () => {
		it( 'opens and closes the business section', async () => {
			const { user } = renderForm( {}, { isOrganizationBehindLink: true } );
			await user.click( screen.getByRole( 'button', { name: 'Buying for a business?' } ) );
			await user.click( screen.getByRole( 'button', { name: 'Not buying for a business' } ) );
			expect( screen.getByRole( 'button', { name: 'Buying for a business?' } ) ).toBeVisible();
		} );

		it( 'can’t be closed while saved VAT details keep it open', () => {
			renderForm( {}, { isOrganizationBehindLink: true, isBusinessOpen: true } );
			expect( screen.getByRole( 'button', { name: 'Not buying for a business' } ) ).toBeDisabled();
		} );
	} );

	describe( 'organization notice', () => {
		const getNotice = () => document.querySelector( '.components-notice' );

		it( 'is hidden until an organization is entered', async () => {
			const { user } = renderForm();
			expect( getNotice() ).not.toBeInTheDocument();
			await user.type( screen.getByLabelText( 'Organization' ), 'A' );
			expect( getNotice() ).toBeVisible();
		} );

		it( 'is shown when the organization is pre-populated', () => {
			renderForm( { organization: 'Acme' } );
			expect( getNotice() ).toBeVisible();
		} );

		it( 'is hidden behind the business link until an organization is entered', async () => {
			const { user } = renderForm( {}, { isOrganizationBehindLink: true } );
			await user.click( screen.getByRole( 'button', { name: 'Buying for a business?' } ) );
			expect( getNotice() ).not.toBeInTheDocument();
			await user.type( screen.getByLabelText( 'Organization' ), 'A' );
			expect( getNotice() ).toBeVisible();
		} );
	} );

	describe( 'phone country', () => {
		const lastPhoneValue = () => mockPhoneInput.mock.lastCall[ 0 ].value;

		beforeEach( () => mockPhoneInput.mockClear() );

		it( 'uses the dialing code of a saved phone number over the detected country', () => {
			renderForm( { countryCode: 'NZ', phone: '+64.211234567' } );

			expect( lastPhoneValue().countryCode ).toBe( 'NZ' );
		} );

		it( 'uses the dialing code of a saved phone number when it differs from the address country', () => {
			renderForm( { countryCode: 'GB', phone: '+64.211234567' } );

			expect( lastPhoneValue().countryCode ).toBe( 'NZ' );
		} );

		it( 'falls back to the address country when there is no phone number', () => {
			renderForm( { countryCode: 'GB', phone: '' } );

			expect( lastPhoneValue().countryCode ).toBe( 'GB' );
		} );
	} );

	it.each( [
		[ 'GB', 'sw1a1aa', 'SW1A 1AA' ],
		[ 'GB', ' sw1a 1aa ', 'SW1A 1AA' ],
		[ 'GB', 'SW1A 1AA', 'SW1A 1AA' ],
		[ 'CA', 'k1a0b1', 'K1A 0B1' ],
		[ 'CA', ' k1a 0b1 ', 'K1A 0B1' ],
		[ 'US', '123456789', '12345-6789' ],
		[ 'US', '90210', '90210' ],
		[ 'GB', '', '' ],
		[ 'GB', '   ', '' ],
	] )( 'formats %s postal code "%s" as "%s" on blur', async ( countryCode, input, expected ) => {
		const { user, onContactDetailsChange } = renderForm( { countryCode } );
		const postalCode = screen.getByRole( 'textbox', { name: /postal code|zip code/i } );

		await user.click( postalCode );
		if ( input ) {
			await user.type( postalCode, input );
		}
		onContactDetailsChange.mockClear();
		await user.tab();

		expect( postalCode ).toHaveValue( expected );
		expect( onContactDetailsChange ).toHaveBeenCalledTimes( 1 );
		expect( onContactDetailsChange ).toHaveBeenLastCalledWith(
			expect.objectContaining( { postalCode: expected, countryCode } )
		);
	} );

	it( 'keeps the formatted postal code when trimming another contact field', async () => {
		const { user, onContactDetailsChange } = renderForm( {
			postalCode: 'sw1a1aa',
			city: ' London ',
			firstName: 'Ada',
			extra: { uk: { registrant_type: 'IND' } },
		} );

		await user.click( screen.getByRole( 'textbox', { name: /^city$/i } ) );
		await user.tab();

		expect( screen.getByRole( 'textbox', { name: /postal code/i } ) ).toHaveValue( 'SW1A 1AA' );
		expect( screen.getByRole( 'textbox', { name: /^city$/i } ) ).toHaveValue( 'London' );
		expect( onContactDetailsChange ).toHaveBeenCalledTimes( 1 );
		expect( onContactDetailsChange ).toHaveBeenLastCalledWith(
			expect.objectContaining( {
				postalCode: 'SW1A 1AA',
				city: 'London',
				firstName: 'Ada',
				extra: { uk: { registrant_type: 'IND' } },
			} )
		);
	} );
} );
