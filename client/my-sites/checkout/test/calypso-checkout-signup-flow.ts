/**
 * @vitest-environment jsdom
 */
import { renderHook } from '@testing-library/react';
import { vi } from 'vitest';
import { useCalypsoCheckoutSignupFlow } from '../calypso-checkout-signup-flow';

let mockIsAffiliateFlow = false;
let mockIsUnifiedFlow = false;

vi.mock( 'calypso/state', () => ( {
	useSelector: ( selector: ( state: unknown ) => unknown ) => selector( {} ),
} ) );
vi.mock( 'calypso/state/signup/flow/selectors', () => ( {
	getIsOnboardingAffiliateFlow: () => mockIsAffiliateFlow,
	getIsOnboardingUnifiedFlow: () => mockIsUnifiedFlow,
} ) );

function renderAt( search: string ) {
	window.history.replaceState( null, '', `/checkout/example.com${ search }` );
	return renderHook( () => useCalypsoCheckoutSignupFlow() ).result.current;
}

describe( 'useCalypsoCheckoutSignupFlow', () => {
	beforeEach( () => {
		mockIsAffiliateFlow = false;
		mockIsUnifiedFlow = false;
	} );

	afterEach( () => {
		window.history.replaceState( null, '', '/' );
	} );

	it( 'returns null when no flow sent the buyer', () => {
		expect( renderAt( '?coupon=FOO' ) ).toBeNull();
	} );

	it( 'reads the flow, signup and steps from the query', () => {
		expect( renderAt( '?flow=onboarding&signup=1&steps_current=3&steps_total=4' ) ).toEqual( {
			name: 'onboarding',
			isSignup: true,
			steps: { current: 3, total: 4 },
			affiliateFlow: null,
		} );
	} );

	it.each( [
		'?steps_current=5&steps_total=4',
		'?steps_current=0&steps_total=4',
		'?steps_total=4',
	] )( 'ignores steps that do not make sense (%s)', ( search ) => {
		expect( renderAt( `?flow=onboarding&${ search.slice( 1 ) }` )?.steps ).toBeNull();
	} );

	it( 'reports the affiliate flow ahead of the unified flow', () => {
		mockIsAffiliateFlow = true;
		mockIsUnifiedFlow = true;
		expect( renderAt( '' )?.affiliateFlow ).toBe( 'onboarding-affiliate' );
	} );

	it( 'reports the unified flow', () => {
		mockIsUnifiedFlow = true;
		expect( renderAt( '' )?.affiliateFlow ).toBe( 'onboarding-unified' );
	} );
} );
