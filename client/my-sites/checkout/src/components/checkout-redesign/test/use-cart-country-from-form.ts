/**
 * @vitest-environment jsdom
 */
import { renderHook } from '@testing-library/react';
import { vi } from 'vitest';
import { useCartCountryFromForm } from '../use-cart-country-from-form';

const state = {
	formCountry: 'BE',
	cartCountry: 'AU',
	isCompleting: false,
	updateLocation: vi.fn( () => Promise.resolve() ),
};

vi.mock( '@automattic/shopping-cart', () => ( {
	useShoppingCart: () => ( {
		responseCart: { tax: { location: { country_code: state.cartCountry } } },
		updateLocation: state.updateLocation,
	} ),
} ) );
vi.mock( 'calypso/my-sites/checkout/src/hooks/use-checkout-host', () => ( {
	useCheckoutCartKey: () => 13579,
} ) );
vi.mock( 'calypso/my-sites/checkout/src/lib/checkout-stores', () => ( {
	contactStepCompletingStore: {},
	useContactDetails: () => ( { countryCode: { value: state.formCountry } } ),
} ) );
vi.mock( 'calypso/my-sites/checkout/src/lib/value-store', () => ( {
	useValueStore: () => state.isCompleting,
} ) );

describe( 'useCartCountryFromForm', () => {
	beforeEach( () => {
		vi.useFakeTimers();
		state.formCountry = 'BE';
		state.cartCountry = 'AU';
		state.isCompleting = false;
		state.updateLocation.mockClear();
	} );
	afterEach( () => {
		vi.useRealTimers();
	} );

	it( 'sends a newly picked country to the cart, so its payment methods follow', () => {
		renderHook( () => useCartCountryFromForm( true ) );
		expect( state.updateLocation ).not.toHaveBeenCalled();
		vi.advanceTimersByTime( 300 );
		expect( state.updateLocation ).toHaveBeenCalledWith( { countryCode: 'BE' } );
	} );

	it( 'leaves the cart alone when it already has that country', () => {
		state.cartCountry = 'BE';
		renderHook( () => useCartCountryFromForm( true ) );
		vi.advanceTimersByTime( 1000 );
		expect( state.updateLocation ).not.toHaveBeenCalled();
	} );

	it( 'waits while Pay is sending the full details', () => {
		state.isCompleting = true;
		renderHook( () => useCartCountryFromForm( true ) );
		vi.advanceTimersByTime( 1000 );
		expect( state.updateLocation ).not.toHaveBeenCalled();
	} );

	it( 'does nothing outside Variant 1', () => {
		renderHook( () => useCartCountryFromForm( false ) );
		vi.advanceTimersByTime( 1000 );
		expect( state.updateLocation ).not.toHaveBeenCalled();
	} );
} );
