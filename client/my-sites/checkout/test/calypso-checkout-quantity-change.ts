/**
 * @vitest-environment jsdom
 */
import { renderHook } from '@testing-library/react';
import { useCalypsoCheckoutQuantityChange } from '../calypso-checkout-quantity-change';

describe( 'useCalypsoCheckoutQuantityChange', () => {
	afterEach( () => {
		window.history.replaceState( null, '', '/' );
	} );

	it( 'puts the quantity in the URL of Akismet checkout, keeping the query and hash', () => {
		window.history.replaceState( null, '', '/checkout/akismet/ak_pro5h_yearly?coupon=FOO#top' );
		const { result } = renderHook( () => useCalypsoCheckoutQuantityChange( 'akismet' ) );

		result.current( { productSlug: 'ak_pro5h_yearly', quantity: 3 } );

		expect( window.location.pathname ).toBe( '/checkout/akismet/ak_pro5h_yearly:-q-3' );
		expect( window.location.search ).toBe( '?coupon=FOO' );
		expect( window.location.hash ).toBe( '#top' );
	} );

	it( 'leaves the quantity out of the URL for a product without one', () => {
		window.history.replaceState( null, '', '/checkout/akismet/ak_pro5h_yearly:-q-3' );
		const { result } = renderHook( () => useCalypsoCheckoutQuantityChange( 'akismet' ) );

		result.current( { productSlug: 'ak_business5k_yearly', quantity: null } );

		expect( window.location.pathname ).toBe( '/checkout/akismet/ak_business5k_yearly' );
	} );

	it( 'does not change the URL outside Akismet checkout', () => {
		window.history.replaceState( null, '', '/checkout/example.com/ak_pro5h_yearly' );
		const { result } = renderHook( () => useCalypsoCheckoutQuantityChange( undefined ) );

		result.current( { productSlug: 'ak_pro5h_yearly', quantity: 3 } );

		expect( window.location.pathname ).toBe( '/checkout/example.com/ak_pro5h_yearly' );
	} );
} );
