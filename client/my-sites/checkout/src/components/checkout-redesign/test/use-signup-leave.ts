/**
 * @vitest-environment jsdom
 */
import { browserLocation } from '@automattic/calypso-url';
import { renderHook } from '@testing-library/react';
import { vi } from 'vitest';
import { SIGNUP_PRICING_URL, useSignupLeave } from '../use-signup-leave';

vi.mock( '@automattic/calypso-url', () => ( { browserLocation: { assign: vi.fn() } } ) );
vi.mock( '@automattic/i18n-utils', () => ( {
	useLocalizeUrl: () => ( url: string ) => url.replace( '.com/', '.com/fr/' ),
} ) );

describe( 'useSignupLeave', () => {
	beforeEach( () => vi.mocked( browserLocation.assign ).mockClear() );

	it( 'sends an emptied signup cart to the pricing page, in the visitor’s language', () => {
		const onLeave = vi.fn();
		const { result } = renderHook( () => useSignupLeave( onLeave, true ) );
		result.current( { hasClearedCart: true } );
		expect( browserLocation.assign ).toHaveBeenCalledWith(
			SIGNUP_PRICING_URL.replace( '.com/', '.com/fr/' )
		);
		expect( onLeave ).not.toHaveBeenCalled();
	} );

	it( 'leaves as usual when the cart still has something in it', () => {
		const onLeave = vi.fn();
		const { result } = renderHook( () => useSignupLeave( onLeave, true ) );
		result.current( { hasClearedCart: false } );
		expect( onLeave ).toHaveBeenCalledWith( { hasClearedCart: false } );
		expect( browserLocation.assign ).not.toHaveBeenCalled();
	} );

	it( 'leaves as usual outside single-page signup', () => {
		const onLeave = vi.fn();
		const { result } = renderHook( () => useSignupLeave( onLeave, false ) );
		result.current( { hasClearedCart: true } );
		expect( onLeave ).toHaveBeenCalledWith( { hasClearedCart: true } );
		expect( browserLocation.assign ).not.toHaveBeenCalled();
	} );
} );
