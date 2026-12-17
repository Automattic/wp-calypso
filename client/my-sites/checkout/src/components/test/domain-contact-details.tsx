/**
 * @vitest-environment jsdom
 */
import { render } from '@testing-library/react';
import { vi } from 'vitest';
import { getCheckoutRedesignIdeas } from '../checkout-redesign';
import { CheckoutRedesignIdeasContext } from '../checkout-redesign/ideas-context';
import DomainContactDetails from '../domain-contact-details';
import { isVatSupportedForCountry } from '../vat-form';
import type { CountryListItem } from '@automattic/wpcom-checkout';

const countries = [
	{
		code: 'GB',
		name: 'United Kingdom',
		has_postal_codes: true,
		vat_supported: true,
		tax_country_codes: [ 'GB', 'XI' ],
	},
	{
		code: 'US',
		name: 'United States',
		has_postal_codes: true,
		vat_supported: false,
		tax_country_codes: [],
	},
] as unknown as CountryListItem[];

const state = { savedVatId: '12345' };
const formFieldProps = vi.fn();

vi.mock( 'calypso/my-sites/checkout/src/hooks/use-country-list', async ( importOriginal ) => ( {
	...( await importOriginal<
		typeof import( 'calypso/my-sites/checkout/src/hooks/use-country-list' )
	>() ),
	default: () => countries,
} ) );

vi.mock( '../vat-form', async ( importOriginal ) => ( {
	...( await importOriginal< typeof import( '../vat-form' ) >() ),
	VatForm: () => null,
	useSavedVatDetails: () => ( { id: state.savedVatId, country: 'GB' } ),
} ) );

vi.mock( '@automattic/shopping-cart', async ( importOriginal ) => ( {
	...( await importOriginal< typeof import( '@automattic/shopping-cart' ) >() ),
	useShoppingCart: () => ( { responseCart: { products: [] } } ),
} ) );

vi.mock( 'calypso/my-sites/checkout/src/hooks/use-checkout-host', () => ( {
	useCheckoutCartKey: () => 'cart',
	useCheckoutUser: () => ( { email: 'test@example.com', email_verified: true } ),
} ) );

vi.mock(
	'calypso/components/domains/contact-details-form-fields/managed-contact-details-form-fields',
	() => ( {
		default: ( props: { isBusinessOpen?: boolean } ) => {
			formFieldProps( props );
			return null;
		},
	} )
);

function renderDetails( countryCode: string ) {
	render(
		<CheckoutRedesignIdeasContext.Provider value={ getCheckoutRedesignIdeas( 'faster_to_pay' ) }>
			<DomainContactDetails
				domainNames={ [ 'example.com' ] }
				contactDetails={ { countryCode } }
				contactDetailsErrors={ {} }
				updateDomainContactFields={ vi.fn() }
				shouldShowContactDetailsValidationErrors={ false }
				isDisabled={ false }
				isLoggedOutCart={ false }
			/>
		</CheckoutRedesignIdeasContext.Provider>
	);
	return formFieldProps.mock.lastCall?.[ 0 ];
}

describe( 'DomainContactDetails business section', () => {
	beforeEach( () => {
		state.savedVatId = '12345';
		formFieldProps.mockClear();
	} );

	it( 'keeps the business section open for saved VAT details in a VAT country', () => {
		expect( renderDetails( 'GB' ).isBusinessOpen ).toBe( true );
	} );

	it( 'leaves the business section free to close in a country without VAT', () => {
		expect( renderDetails( 'US' ).isBusinessOpen ).toBe( false );
	} );

	it( 'leaves the business section free to close without saved VAT details', () => {
		state.savedVatId = '';
		expect( renderDetails( 'GB' ).isBusinessOpen ).toBe( false );
	} );
} );

describe( 'isVatSupportedForCountry', () => {
	it( 'accepts a VAT country and its tax countries', () => {
		expect( isVatSupportedForCountry( countries, 'GB' ) ).toBe( true );
		expect( isVatSupportedForCountry( countries, 'XI' ) ).toBe( true );
	} );

	it( 'rejects a country without VAT', () => {
		expect( isVatSupportedForCountry( countries, 'US' ) ).toBe( false );
	} );
} );
