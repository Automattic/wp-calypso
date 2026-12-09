/**
 * @vitest-environment jsdom
 */
import { renderHook } from '@testing-library/react';
import { vi } from 'vitest';
import { recordCartTaxSource, useFormTaxLocation } from '../use-form-tax-location';
import type { ResponseCart } from '@automattic/shopping-cart';
import type { CountryListItem, VatDetails } from '@automattic/wpcom-checkout';

const state = {
	cartLocation: {} as Record< string, unknown >,
	contact: {} as Record< string, string >,
	vatDetails: {} as VatDetails,
};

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
	{
		code: 'CA',
		name: 'Canada',
		has_postal_codes: true,
		vat_supported: false,
		tax_country_codes: [],
		tax_needs_city: true,
	},
] as unknown as CountryListItem[];

const cart = () =>
	( {
		products: [],
		tax: { location: state.cartLocation, display_taxes: true },
	} ) as unknown as ResponseCart;

vi.mock( '@automattic/shopping-cart', () => ( {
	useShoppingCart: () => ( { responseCart: cart() } ),
} ) );
vi.mock( 'calypso/my-sites/checkout/src/hooks/use-checkout-host', () => ( {
	useCheckoutCartKey: () => 13579,
} ) );
vi.mock( 'calypso/my-sites/checkout/src/hooks/use-country-list', () => ( {
	default: () => countries,
	isVatSupported: ( country: CountryListItem ) => country.vat_supported,
} ) );
vi.mock( 'calypso/my-sites/checkout/src/lib/checkout-stores', async () => {
	const { createValueStore } = await import( 'calypso/my-sites/checkout/src/lib/value-store' );
	return {
		vatDetailsInFormStore: createValueStore( {} ),
		useContactDetails: () =>
			Object.fromEntries(
				Object.entries( state.contact ).map( ( [ key, value ] ) => [ key, { value } ] )
			),
	};
} );

async function setVatDetails( details: VatDetails ) {
	const { vatDetailsInFormStore } =
		await import( 'calypso/my-sites/checkout/src/lib/checkout-stores' );
	vatDetailsInFormStore.set( details );
}

describe( 'useFormTaxLocation', () => {
	beforeEach( async () => {
		await setVatDetails( {} );
	} );

	it( 'keeps a Northern Ireland cart before the VAT form has its saved details', () => {
		state.cartLocation = { country_code: 'XI', postal_code: 'BT11AA', vat_id: '123' };
		state.contact = { countryCode: 'GB', postalCode: 'BT1 1AA' };
		const { result } = renderHook( () => useFormTaxLocation() );
		expect( result.current.location?.countryCode ).toBe( 'XI' );
		expect( result.current.isCurrent ).toBe( true );
	} );

	it( 'sends no VAT ID once the form has none, as Pay would', () => {
		state.cartLocation = { country_code: 'GB', postal_code: 'SW1A1AA', vat_id: '123' };
		state.contact = { countryCode: 'US', postalCode: '02108' };
		const { result } = renderHook( () => useFormTaxLocation() );
		expect( result.current.location?.vatId ).toBe( '' );
		expect( result.current.location?.isForBusiness ).toBe( false );
	} );

	it( 'keeps the cart’s checked VAT ID while the form has one', async () => {
		await setVatDetails( { country: 'GB', id: 'NEW-UNCHECKED' } );
		state.cartLocation = { country_code: 'GB', postal_code: 'SW1A1AA', vat_id: '123' };
		state.contact = { countryCode: 'GB', postalCode: 'SW1A 1AA' };
		const { result } = renderHook( () => useFormTaxLocation() );
		expect( result.current.location?.vatId ).toBe( '123' );
	} );

	it( 'counts a city the server tidied as the form’s, once that send returned it', () => {
		state.contact = { countryCode: 'CA', postalCode: 'M5V 2T6', city: 'toronto ' };
		state.cartLocation = { country_code: 'CA', postal_code: 'M5V2T6', city: 'Toronto (City)' };
		const { result, rerender } = renderHook( () => useFormTaxLocation() );
		expect( result.current.isCurrent ).toBe( false );
		const sent = result.current.location;
		if ( ! sent ) {
			throw new Error( 'No location' );
		}
		recordCartTaxSource( sent, cart() );
		rerender();
		expect( result.current.isCurrent ).toBe( true );
	} );
} );
