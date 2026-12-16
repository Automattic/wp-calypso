/**
 * @vitest-environment jsdom
 */
import { renderHook } from '@testing-library/react';
import { vi } from 'vitest';
import { signupCheckoutStore } from '../../../lib/checkout-stores';
import { SIGNUP_PRICING_URL, useMarkSignupCheckout, useSignupLeaveUrl } from '../use-signup-leave';

vi.mock( '@automattic/i18n-utils', () => {
	const localizeUrl = ( url: string ) => url.replace( '.com/', '.com/fr/' );
	return { useLocalizeUrl: () => localizeUrl };
} );

describe( 'leaving single-page signup', () => {
	beforeEach( () => signupCheckoutStore.reset() );

	it( 'goes to the pricing page, in the visitor’s language, while checkout shows signup', () => {
		const mark = renderHook( () => useMarkSignupCheckout( true ) );
		const { result } = renderHook( () => useSignupLeaveUrl() );
		expect( result.current() ).toBe( SIGNUP_PRICING_URL.replace( '.com/', '.com/fr/' ) );
		mark.unmount();
		expect( result.current() ).toBeUndefined();
	} );

	it( 'returns the same function on every render', () => {
		const { result, rerender } = renderHook( () => useSignupLeaveUrl() );
		const first = result.current;
		rerender();
		expect( result.current ).toBe( first );
	} );

	it( 'leaves the host’s own way out alone elsewhere', () => {
		renderHook( () => useMarkSignupCheckout( false ) );
		const { result } = renderHook( () => useSignupLeaveUrl() );
		expect( result.current() ).toBeUndefined();
	} );
} );
