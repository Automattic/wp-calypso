/**
 * @vitest-environment jsdom
 */
import { useViewportMatch } from '@wordpress/compose';
import { vi } from 'vitest';
import { RegionAddressFieldsets, RegionAddressFieldsLayout } from '../../region-address-fieldsets';
import {
	CHECKOUT_EU_ADDRESS_FORMAT_COUNTRY_CODES,
	CHECKOUT_UK_ADDRESS_FORMAT_COUNTRY_CODES,
} from '../constants';
import type { CountryListItem } from '../types';
import type { DomainContactValidationResponse } from '@automattic/api-core';

vi.mock( '@wordpress/compose', () => ( {
	useViewportMatch: vi.fn( () => false ), // Default to desktop view
} ) );

const asyncValidator = () => Promise.resolve( {} as DomainContactValidationResponse );

describe( 'Region Address Fieldsets', () => {
	const mockStatesListUS = [
		{ code: 'CA', name: 'California' },
		{ code: 'NY', name: 'New York' },
	];

	const mockStatesListCA = [
		{ code: 'ON', name: 'Ontario' },
		{ code: 'BC', name: 'British Columbia' },
	];

	const mockCountryListWithPostalCodes: CountryListItem[] = [
		{ code: 'US', name: 'United States', has_postal_codes: true, vat_supported: false },
		{ code: 'CA', name: 'Canada', has_postal_codes: true, vat_supported: false },
		{ code: 'GB', name: 'United Kingdom', has_postal_codes: true, vat_supported: false },
		{ code: 'DE', name: 'Germany', has_postal_codes: true, vat_supported: false },
		{ code: 'FR', name: 'France', has_postal_codes: true, vat_supported: false },
		{ code: 'AR', name: 'Argentina', has_postal_codes: true, vat_supported: false },
		{ code: 'IE', name: 'Ireland', has_postal_codes: true, vat_supported: false },
		{ code: 'NL', name: 'Netherlands', has_postal_codes: true, vat_supported: false },
		{ code: 'BE', name: 'Belgium', has_postal_codes: true, vat_supported: false },
	];

	const mockCountryListWithoutPostalCodes: CountryListItem[] = [
		{ code: 'AE', name: 'United Arab Emirates', has_postal_codes: false, vat_supported: false },
		{ code: 'HK', name: 'Hong Kong', has_postal_codes: false, vat_supported: false },
		{ code: 'SG', name: 'Singapore', has_postal_codes: false, vat_supported: false },
	];

	describe( 'RegionAddressFieldsets function', () => {
		test( 'should return standard address fields for US without states', () => {
			const fields = RegionAddressFieldsets( undefined, 'US', asyncValidator );

			expect( fields ).toHaveLength( 5 ); // address1, address2, city, state, postalCode
			expect( fields.find( ( f ) => f.id === 'address1' ) ).toBeDefined();
			expect( fields.find( ( f ) => f.id === 'address2' ) ).toBeDefined();
			expect( fields.find( ( f ) => f.id === 'city' ) ).toBeDefined();
			expect( fields.find( ( f ) => f.id === 'state' ) ).toBeDefined();
			expect( fields.find( ( f ) => f.id === 'postalCode' ) ).toBeDefined();
		} );

		test( 'should render the state field as a combobox when states list is provided', () => {
			const fields = RegionAddressFieldsets( mockStatesListUS, 'US', asyncValidator );
			const stateField = fields.find( ( f ) => f.id === 'state' );

			expect( stateField ).toBeDefined();
			expect( stateField!.Edit ).toBe( 'combobox' );
		} );

		test( 'should use ZIP code label for US postal code', () => {
			const fields = RegionAddressFieldsets( undefined, 'US', asyncValidator );
			const postalCodeField = fields.find( ( f ) => f.id === 'postalCode' );

			expect( postalCodeField!.label ).toBe( 'ZIP code' );
		} );

		test( 'should use Postal Code label for non-US countries', () => {
			const fields = RegionAddressFieldsets( undefined, 'CA', asyncValidator );
			const postalCodeField = fields.find( ( f ) => f.id === 'postalCode' );

			expect( postalCodeField!.label ).toBe( 'Postal Code' );
		} );

		test( 'should mark required fields as required', () => {
			const fields = RegionAddressFieldsets( undefined, 'US', asyncValidator );

			expect( fields.find( ( f ) => f.id === 'address1' )!.isValid?.required ).toBe( true );
			expect( fields.find( ( f ) => f.id === 'city' )!.isValid?.required ).toBe( true );
			expect( fields.find( ( f ) => f.id === 'postalCode' )!.isValid?.required ).toBe( true );
			expect( fields.find( ( f ) => f.id === 'address2' )!.isValid?.required ).toBeUndefined();
		} );
	} );

	describe( 'RegionAddressFieldsLayout function', () => {
		test( 'should return EU layout for EU countries without states (with postal codes)', () => {
			const layout = RegionAddressFieldsLayout( {
				statesList: undefined,
				countryList: mockCountryListWithPostalCodes,
				countryCode: CHECKOUT_EU_ADDRESS_FORMAT_COUNTRY_CODES[ 0 ], // 'AR'
			} );

			expect( layout ).toEqual( [
				'address1',
				'address2',
				{
					id: 'location-row',
					layout: {
						type: 'row',
						alignment: 'start',
					},
					children: [ 'postalCode', 'city' ],
				},
			] );
		} );

		test( 'should return EU layout for EU countries without states (without postal codes)', () => {
			const layout = RegionAddressFieldsLayout( {
				statesList: undefined,
				countryList: mockCountryListWithoutPostalCodes,
				countryCode: 'AR', // EU country not in the postal codes list
			} );

			expect( layout ).toEqual( [
				'address1',
				'address2',
				{
					id: 'location-row',
					layout: {
						type: 'row',
						alignment: 'start',
					},
					children: [ 'city' ],
				},
			] );
		} );

		test( 'should return UK layout for UK countries without states (with postal codes)', () => {
			const layout = RegionAddressFieldsLayout( {
				statesList: undefined,
				countryList: mockCountryListWithPostalCodes,
				countryCode: CHECKOUT_UK_ADDRESS_FORMAT_COUNTRY_CODES[ 0 ], // 'GB'
			} );

			expect( layout ).toEqual( [
				'address1',
				'address2',
				{
					id: 'location-row',
					layout: {
						type: 'row',
						alignment: 'start',
					},
					children: [ 'city', 'postalCode' ],
				},
			] );
		} );

		test( 'should return UK layout for UK countries without states (without postal codes)', () => {
			const layout = RegionAddressFieldsLayout( {
				statesList: undefined,
				countryList: mockCountryListWithoutPostalCodes,
				countryCode: 'GB', // UK country not in the postal codes list
			} );

			expect( layout ).toEqual( [
				'address1',
				'address2',
				{
					id: 'location-row',
					layout: {
						type: 'row',
						alignment: 'start',
					},
					children: [ 'city' ],
				},
			] );
		} );

		test( 'should return US layout for countries with states (desktop, with postal codes)', () => {
			vi.mocked( useViewportMatch ).mockReturnValue( false );

			const layout = RegionAddressFieldsLayout( {
				statesList: mockStatesListUS,
				countryList: mockCountryListWithPostalCodes,
				countryCode: 'US',
			} );

			expect( layout ).toEqual( [
				'address1',
				'address2',
				{
					id: 'location-row',
					layout: {
						type: 'row',
						alignment: 'start',
					},
					children: [ 'city', 'state', 'postalCode' ],
				},
			] );
		} );

		test( 'should return US layout for countries with states (desktop, without postal codes)', () => {
			vi.mocked( useViewportMatch ).mockReturnValue( false );

			const layout = RegionAddressFieldsLayout( {
				statesList: mockStatesListUS,
				countryList: mockCountryListWithoutPostalCodes,
				countryCode: 'US', // US not in the no-postal-codes list
			} );

			expect( layout ).toEqual( [
				'address1',
				'address2',
				{
					id: 'location-row',
					layout: {
						type: 'row',
						alignment: 'start',
					},
					children: [ 'city', 'state' ],
				},
			] );
		} );

		test( 'should return US layout for countries with states (mobile, with postal codes)', () => {
			vi.mocked( useViewportMatch ).mockReturnValue( true );

			const layout = RegionAddressFieldsLayout( {
				statesList: mockStatesListUS,
				countryList: mockCountryListWithPostalCodes,
				countryCode: 'US',
			} );

			expect( layout ).toEqual( [
				'address1',
				'address2',
				{
					id: 'location-row',
					layout: {
						type: 'row',
						alignment: 'start',
					},
					children: [ 'city', 'state' ],
				},
				'postalCode',
			] );
		} );

		test( 'should return US layout for countries with states (mobile, without postal codes)', () => {
			vi.mocked( useViewportMatch ).mockReturnValue( true );

			const layout = RegionAddressFieldsLayout( {
				statesList: mockStatesListUS,
				countryList: mockCountryListWithoutPostalCodes,
				countryCode: 'US', // US not in the no-postal-codes list
			} );

			expect( layout ).toEqual( [
				'address1',
				'address2',
				{
					id: 'location-row',
					layout: {
						type: 'row',
						alignment: 'start',
					},
					children: [ 'city', 'state' ],
				},
			] );
		} );
	} );

	describe( 'State field behavior', () => {
		test( 'should be an optional free-text field when no states list is provided', () => {
			const fields = RegionAddressFieldsets( undefined, 'US', asyncValidator );
			const stateField = fields.find( ( f ) => f.id === 'state' )!;

			expect( stateField.label ).toBe( 'State' );
			expect( stateField.Edit ).toBeUndefined();
			expect( stateField.elements ).toBeUndefined();
			expect( stateField.isValid?.required ).toBeUndefined();
		} );

		test( 'should offer the states list as required elements when one is provided', () => {
			const fields = RegionAddressFieldsets( mockStatesListUS, 'US', asyncValidator );
			const stateField = fields.find( ( f ) => f.id === 'state' )!;

			expect( stateField.label ).toBe( 'Select State' );
			expect( stateField.placeholder ).toBe( 'Select State' );
			expect( stateField.elements ).toEqual( [
				{ label: 'California', value: 'CA' },
				{ label: 'New York', value: 'NY' },
			] );
			expect( stateField.isValid?.required ).toBe( true );
		} );

		test( 'should use correct state label for Canada', () => {
			const fields = RegionAddressFieldsets( mockStatesListCA, 'CA', asyncValidator );
			const stateField = fields.find( ( f ) => f.id === 'state' )!;

			expect( stateField.label ).toBe( 'Select Province' );
			expect( stateField.placeholder ).toBe( 'Select Province' );
		} );
	} );

	describe( 'Postal code support logic', () => {
		test( 'should handle empty country list gracefully', () => {
			const layout = RegionAddressFieldsLayout( {
				statesList: undefined,
				countryList: undefined,
				countryCode: 'US',
			} );

			// Should default to US layout without postal code when country list is empty
			expect( layout ).toEqual( [
				'address1',
				'address2',
				{
					id: 'location-row',
					layout: {
						type: 'row',
						alignment: 'start',
					},
					children: [ 'city', 'state' ],
				},
			] );
		} );

		test( 'should handle country not in list', () => {
			const layout = RegionAddressFieldsLayout( {
				statesList: undefined,
				countryList: mockCountryListWithPostalCodes,
				countryCode: 'XX', // Non-existent country
			} );

			// Should default to US layout without postal code when country is not found
			expect( layout ).toEqual( [
				'address1',
				'address2',
				{
					id: 'location-row',
					layout: {
						type: 'row',
						alignment: 'start',
					},
					children: [ 'city', 'state' ],
				},
			] );
		} );

		test( 'should respect has_postal_codes: false for specific countries', () => {
			const countryListWithMixedSupport: CountryListItem[] = [
				{ code: 'AE', name: 'UAE', has_postal_codes: false, vat_supported: false },
				{ code: 'US', name: 'United States', has_postal_codes: true, vat_supported: false },
			];

			const layoutAE = RegionAddressFieldsLayout( {
				statesList: undefined,
				countryList: countryListWithMixedSupport,
				countryCode: 'AE',
			} );

			const layoutUS = RegionAddressFieldsLayout( {
				statesList: undefined,
				countryList: countryListWithMixedSupport,
				countryCode: 'US',
			} );

			// AE should not have postal code
			expect( layoutAE ).toEqual( [
				'address1',
				'address2',
				{
					id: 'location-row',
					layout: {
						type: 'row',
						alignment: 'start',
					},
					children: [ 'city', 'state' ],
				},
			] );

			// US should have postal code
			expect( layoutUS ).toEqual( [
				'address1',
				'address2',
				{
					id: 'location-row',
					layout: {
						type: 'row',
						alignment: 'start',
					},
					children: [ 'city', 'state' ],
				},
				'postalCode',
			] );
		} );

		test( 'should handle VAT-supported countries with tax_country_codes', () => {
			const countryListWithVAT: CountryListItem[] = [
				{
					code: 'NL',
					name: 'Netherlands',
					has_postal_codes: true,
					vat_supported: true,
					tax_country_codes: [ 'NL', 'BE' ],
				},
			];

			// Test with main country code (NL is EU country)
			const layoutNL = RegionAddressFieldsLayout( {
				statesList: undefined,
				countryList: countryListWithVAT,
				countryCode: 'NL',
			} );

			// Test with tax country code (BE is not in CHECKOUT_EU_ADDRESS_FORMAT_COUNTRY_CODES, so uses default layout)
			const layoutBE = RegionAddressFieldsLayout( {
				statesList: undefined,
				countryList: countryListWithVAT,
				countryCode: 'BE',
			} );

			// NL should use EU layout with postal codes
			expect( layoutNL ).toEqual( [
				'address1',
				'address2',
				{
					id: 'location-row',
					layout: {
						type: 'row',
						alignment: 'start',
					},
					children: [ 'postalCode', 'city' ],
				},
			] );

			// BE should use default layout with postal codes (mobile style)
			expect( layoutBE ).toEqual( [
				'address1',
				'address2',
				{
					id: 'location-row',
					layout: {
						type: 'row',
						alignment: 'start',
					},
					children: [ 'city', 'state' ],
				},
				'postalCode',
			] );
		} );
	} );

	describe( 'Integration with original test scenarios', () => {
		test( 'should handle default US behavior (equivalent to old UsAddressFieldset)', () => {
			const fields = RegionAddressFieldsets( undefined, 'US', asyncValidator );
			const layout = RegionAddressFieldsLayout( {
				statesList: undefined,
				countryList: mockCountryListWithPostalCodes,
				countryCode: 'US',
			} );

			// Should have all standard address fields
			expect( fields.find( ( f ) => f.id === 'address1' ) ).toBeDefined();
			expect( fields.find( ( f ) => f.id === 'address2' ) ).toBeDefined();
			expect( fields.find( ( f ) => f.id === 'city' ) ).toBeDefined();
			expect( fields.find( ( f ) => f.id === 'state' ) ).toBeDefined();
			expect( fields.find( ( f ) => f.id === 'postalCode' ) ).toBeDefined();

			// Should use default layout (mobile-style since no states list means mobile layout)
			expect( layout ).toEqual( [
				'address1',
				'address2',
				{
					id: 'location-row',
					layout: {
						type: 'row',
						alignment: 'start',
					},
					children: [ 'city', 'state' ],
				},
				'postalCode',
			] );
		} );

		test( 'should handle UK region behavior (equivalent to old UkAddressFieldset)', () => {
			const countryCode = CHECKOUT_UK_ADDRESS_FORMAT_COUNTRY_CODES[ 0 ];
			const layout = RegionAddressFieldsLayout( {
				statesList: undefined,
				countryList: mockCountryListWithPostalCodes,
				countryCode,
			} );

			// Should use UK-style layout (city before postal code)
			expect( layout ).toEqual( [
				'address1',
				'address2',
				{
					id: 'location-row',
					layout: {
						type: 'row',
						alignment: 'start',
					},
					children: [ 'city', 'postalCode' ],
				},
			] );
		} );

		test( 'should handle EU region behavior (equivalent to old EuAddressFieldset)', () => {
			const countryCode = CHECKOUT_EU_ADDRESS_FORMAT_COUNTRY_CODES[ 0 ];
			const layout = RegionAddressFieldsLayout( {
				statesList: undefined,
				countryList: mockCountryListWithPostalCodes,
				countryCode,
			} );

			// Should use EU-style layout (postal code before city)
			expect( layout ).toEqual( [
				'address1',
				'address2',
				{
					id: 'location-row',
					layout: {
						type: 'row',
						alignment: 'start',
					},
					children: [ 'postalCode', 'city' ],
				},
			] );
		} );

		test( 'should override EU layout when country has states (equivalent to old behavior)', () => {
			const countryCode = CHECKOUT_EU_ADDRESS_FORMAT_COUNTRY_CODES[ 0 ];
			const layout = RegionAddressFieldsLayout( {
				statesList: mockStatesListUS,
				countryList: mockCountryListWithPostalCodes,
				countryCode,
			} );

			// Should use US-style layout even for EU country when states are present
			expect( layout ).toEqual(
				expect.arrayContaining( [
					'address1',
					'address2',
					expect.objectContaining( {
						children: expect.arrayContaining( [ 'city', 'state' ] ),
					} ),
				] )
			);
		} );

		test( 'should override UK layout when country has states (equivalent to old behavior)', () => {
			const countryCode = CHECKOUT_UK_ADDRESS_FORMAT_COUNTRY_CODES[ 0 ];
			const layout = RegionAddressFieldsLayout( {
				statesList: mockStatesListUS,
				countryList: mockCountryListWithPostalCodes,
				countryCode,
			} );

			// Should use US-style layout even for UK country when states are present
			expect( layout ).toEqual(
				expect.arrayContaining( [
					'address1',
					'address2',
					expect.objectContaining( {
						children: expect.arrayContaining( [ 'city', 'state' ] ),
					} ),
				] )
			);
		} );
	} );
} );
