/**
 * @vitest-environment jsdom
 */
import { renderHook } from '@testing-library/react';
import { vi } from 'vitest';
import {
	hasShopperEditedContactDetails,
	useCartLocationFromForm,
} from '../use-cart-location-from-form';
import type { TaxLocationUpdate } from '@automattic/shopping-cart';
import type { ManagedContactDetails } from '@automattic/wpcom-checkout';

const boston = { countryCode: 'US', postalCode: '02108', subdivisionCode: 'MA' };

const state = {
	cartCountry: 'AU',
	location: boston as TaxLocationUpdate | undefined,
	isComplete: true,
	isCurrent: false,
	isCompleting: false,
	hasEdits: true,
	cartLocationKey: 'cart-before',
	updateLocation: vi.fn( () => Promise.resolve( {} ) ),
	recordCartTaxSource: vi.fn( ( ...args: unknown[] ) => args ),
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
	useContactDetails: () => ( {
		countryCode: { value: 'US', isTouched: state.hasEdits, errors: [] },
		postalCode: { value: '02108', isTouched: false, errors: [] },
		tldExtraFields: {},
	} ),
} ) );
vi.mock( 'calypso/my-sites/checkout/src/lib/value-store', () => ( {
	useValueStore: () => state.isCompleting,
} ) );
vi.mock( '../use-form-tax-location', () => ( {
	getCartLocationKey: ( cart: object ) =>
		'tax' in cart ? state.cartLocationKey : 'cart-after-update',
	recordCartTaxSource: ( ...args: unknown[] ) => state.recordCartTaxSource( ...args ),
	useFormTaxLocation: () => ( {
		location: state.location,
		isComplete: state.isComplete,
		isCurrent: state.isCurrent,
	} ),
} ) );

describe( 'useCartLocationFromForm', () => {
	beforeEach( () => {
		vi.useFakeTimers();
		state.cartCountry = 'US';
		state.location = boston;
		state.isComplete = true;
		state.isCurrent = false;
		state.isCompleting = false;
		state.hasEdits = true;
		state.cartLocationKey = 'cart-before';
		state.updateLocation.mockReset();
		state.updateLocation.mockImplementation( () => Promise.resolve( {} ) );
		state.recordCartTaxSource.mockClear();
	} );
	afterEach( () => {
		vi.useRealTimers();
	} );

	it( 'sends a complete address once the shopper stops typing, so the total includes tax', () => {
		renderHook( () => useCartLocationFromForm( true ) );
		vi.advanceTimersByTime( 900 );
		expect( state.updateLocation ).not.toHaveBeenCalled();
		vi.advanceTimersByTime( 100 );
		expect( state.updateLocation ).toHaveBeenCalledWith( boston );
	} );

	it( 'sends nothing until the shopper edits the form, leaving loaded details to the contact step', () => {
		state.hasEdits = false;
		state.cartCountry = 'US';
		state.location = { countryCode: 'SG', postalCode: '' };
		state.isComplete = false;
		renderHook( () => useCartLocationFromForm( true ) );
		vi.advanceTimersByTime( 2000 );
		expect( state.updateLocation ).not.toHaveBeenCalled();
	} );

	it( 'sends only a newly picked country while the address is incomplete', () => {
		state.cartCountry = 'AU';
		state.location = { countryCode: 'BE', postalCode: '' };
		state.isComplete = false;
		renderHook( () => useCartLocationFromForm( true ) );
		vi.advanceTimersByTime( 300 );
		expect( state.updateLocation ).toHaveBeenCalledWith( { countryCode: 'BE' } );
	} );

	it( 'sends nothing for an incomplete address in the cart’s own country', () => {
		state.location = { countryCode: 'US', postalCode: '021' };
		state.isComplete = false;
		renderHook( () => useCartLocationFromForm( true ) );
		vi.advanceTimersByTime( 2000 );
		expect( state.updateLocation ).not.toHaveBeenCalled();
	} );

	it( 'leaves the cart alone when its tax already comes from the address', () => {
		state.isCurrent = true;
		renderHook( () => useCartLocationFromForm( true ) );
		vi.advanceTimersByTime( 2000 );
		expect( state.updateLocation ).not.toHaveBeenCalled();
	} );

	it( 'keeps a Northern Ireland VAT location, whose country isn’t the form’s', () => {
		state.cartCountry = 'XI';
		state.location = { countryCode: 'XI', postalCode: 'BT1 1AA' };
		state.isCurrent = true;
		renderHook( () => useCartLocationFromForm( true ) );
		vi.advanceTimersByTime( 2000 );
		expect( state.updateLocation ).not.toHaveBeenCalled();
	} );

	it( 'doesn’t send an address again while the cart holds what it came back as', async () => {
		const { rerender } = renderHook( () => useCartLocationFromForm( true ) );
		vi.advanceTimersByTime( 1000 );
		await vi.waitFor( () => expect( state.recordCartTaxSource ).toHaveBeenCalled() );
		state.cartLocationKey = 'cart-after-update';
		state.location = { ...boston };
		rerender();
		vi.advanceTimersByTime( 2000 );
		expect( state.updateLocation ).toHaveBeenCalledTimes( 1 );
	} );

	it( 'sends an address again once something else changed the cart', async () => {
		const { rerender } = renderHook( () => useCartLocationFromForm( true ) );
		vi.advanceTimersByTime( 1000 );
		await vi.waitFor( () => expect( state.recordCartTaxSource ).toHaveBeenCalled() );
		state.cartLocationKey = 'cart-from-pay';
		rerender();
		vi.advanceTimersByTime( 1000 );
		expect( state.updateLocation ).toHaveBeenCalledTimes( 2 );
	} );

	it( 'can send an address again after the update failed', async () => {
		state.updateLocation.mockImplementationOnce( () => Promise.reject( new Error( 'failed' ) ) );
		const { rerender } = renderHook( () => useCartLocationFromForm( true ) );
		vi.advanceTimersByTime( 1000 );
		await vi.waitFor( () => expect( state.updateLocation ).toHaveBeenCalledTimes( 1 ) );
		await Promise.resolve();
		state.cartLocationKey = 'cart-after-failure';
		rerender();
		vi.advanceTimersByTime( 1000 );
		expect( state.updateLocation ).toHaveBeenCalledTimes( 2 );
	} );

	it( 'records the cart’s tax as the address’s only for a whole address', async () => {
		state.cartCountry = 'AU';
		state.location = { countryCode: 'BE', postalCode: '' };
		state.isComplete = false;
		renderHook( () => useCartLocationFromForm( true ) );
		vi.advanceTimersByTime( 300 );
		await Promise.resolve();
		expect( state.recordCartTaxSource ).not.toHaveBeenCalled();
	} );

	it( 'waits while Pay is sending the full details', () => {
		state.isCompleting = true;
		renderHook( () => useCartLocationFromForm( true ) );
		vi.advanceTimersByTime( 2000 );
		expect( state.updateLocation ).not.toHaveBeenCalled();
	} );

	it( 'does nothing outside Variant 1', () => {
		renderHook( () => useCartLocationFromForm( false ) );
		vi.advanceTimersByTime( 2000 );
		expect( state.updateLocation ).not.toHaveBeenCalled();
	} );
} );

describe( 'hasShopperEditedContactDetails', () => {
	const field = ( isTouched: boolean ) => ( { value: 'x', isTouched, errors: [] } );
	it( 'is false for details put in the form for the shopper', () => {
		expect(
			hasShopperEditedContactDetails( {
				countryCode: field( false ),
				postalCode: field( false ),
				tldExtraFields: {},
			} as ManagedContactDetails )
		).toBe( false );
	} );
	it( 'is true once the shopper changes a field', () => {
		expect(
			hasShopperEditedContactDetails( {
				countryCode: field( false ),
				city: field( true ),
				tldExtraFields: {},
			} as ManagedContactDetails )
		).toBe( true );
	} );
} );
