import { isCartTaxFromLocation, isTaxLocationComplete } from '../use-form-tax-location';
import type { ResponseCart } from '@automattic/shopping-cart';
import type { CountryListItem } from '@automattic/wpcom-checkout';

const country = ( code: string, extra: Partial< CountryListItem > = {} ) =>
	( {
		code,
		name: code,
		has_postal_codes: true,
		vat_supported: false,
		tax_country_codes: [],
		...extra,
	} ) as CountryListItem;

const countries = [
	country( 'US' ),
	country( 'CA', { tax_needs_subdivision: true } ),
	country( 'AE', { has_postal_codes: false } ),
	country( 'GB', { vat_supported: true, tax_country_codes: [ 'GB', 'XI' ] } ),
];

const cartAt = ( location: Partial< ResponseCart[ 'tax' ][ 'location' ] > ) =>
	( { tax: { location, display_taxes: true } } ) as unknown as ResponseCart;

describe( 'isTaxLocationComplete', () => {
	it( 'needs a valid US ZIP code, with or without its last four digits', () => {
		expect( isTaxLocationComplete( countries, { countryCode: 'US', postalCode: '021' } ) ).toBe(
			false
		);
		expect( isTaxLocationComplete( countries, { countryCode: 'US', postalCode: '02108' } ) ).toBe(
			true
		);
		expect(
			isTaxLocationComplete( countries, { countryCode: 'US', postalCode: '02108-1234' } )
		).toBe( true );
	} );

	it( 'needs the province where the tax depends on it', () => {
		expect( isTaxLocationComplete( countries, { countryCode: 'CA', postalCode: 'M5V 2T6' } ) ).toBe(
			false
		);
		expect(
			isTaxLocationComplete( countries, {
				countryCode: 'CA',
				postalCode: 'M5V 2T6',
				subdivisionCode: 'ON',
			} )
		).toBe( true );
	} );

	it( 'needs only the country where there are no postal codes', () => {
		expect( isTaxLocationComplete( countries, { countryCode: 'AE', postalCode: '' } ) ).toBe(
			true
		);
	} );

	it( 'is never complete before the countries load', () => {
		expect( isTaxLocationComplete( [], { countryCode: 'US', postalCode: '02108' } ) ).toBe( false );
	} );
} );

describe( 'isCartTaxFromLocation', () => {
	it( 'matches the cart’s location however the postal code is spaced or cased', () => {
		expect(
			isCartTaxFromLocation( cartAt( { country_code: 'GB', postal_code: 'SW1A1AA' } ), countries, {
				countryCode: 'GB',
				postalCode: 'sw1a 1aa',
			} )
		).toBe( true );
	} );

	it( 'matches a US ZIP+4 to the ZIP code the cart keeps', () => {
		expect(
			isCartTaxFromLocation( cartAt( { country_code: 'US', postal_code: '02108' } ), countries, {
				countryCode: 'US',
				postalCode: '02108-1234',
			} )
		).toBe( true );
	} );

	it( 'doesn’t match a cart that has only the country', () => {
		expect(
			isCartTaxFromLocation( cartAt( { country_code: 'US' } ), countries, {
				countryCode: 'US',
				postalCode: '02108',
			} )
		).toBe( false );
	} );

	it( 'doesn’t match another province', () => {
		expect(
			isCartTaxFromLocation(
				cartAt( { country_code: 'CA', postal_code: 'M5V2T6', subdivision_code: 'QC' } ),
				countries,
				{ countryCode: 'CA', postalCode: 'M5V 2T6', subdivisionCode: 'ON' }
			)
		).toBe( false );
	} );
} );
