/**
 * @vitest-environment jsdom
 */
import { browserLocation } from '@automattic/calypso-url';
import { vi } from 'vitest';
import { retrieveSignupDestination } from 'calypso/signup/storageUtils';
import onboardingUnified from '../flows/onboarding-unified/onboarding-unified';
import { STEPS } from '../internals/steps';
import { hasTransferIntent } from '../internals/steps-repository/post-checkout/transfer-intent';
import { renderFlow } from './helpers';

describe( 'Onboarding Unified Flow', () => {
	beforeEach( () => {
		window.history.replaceState( null, '', '/setup/onboarding-unified/plans' );
		vi.spyOn( browserLocation, 'assign' ).mockImplementation( () => {} );
		vi.spyOn( browserLocation, 'replace' ).mockImplementation( () => {} );
	} );

	afterEach( () => {
		vi.restoreAllMocks();
		window.history.replaceState( null, '', '/' );
	} );

	// Without it, post-checkout onboarding can't tell this tab came from our checkout, and asks
	// before starting a transfer the purchase needs.
	it( 'returns from checkout with a transfer intent this tab stored', async () => {
		const { runUseStepNavigationSubmit } = renderFlow( onboardingUnified );

		await runUseStepNavigationSubmit( {
			currentStep: STEPS.UNIFIED_PLANS.slug,
			currentURL: '/setup/onboarding-unified/plans',
			dependencies: { cartItems: [ { product_slug: 'business-bundle' } ] },
		} );

		const destination = new URL( retrieveSignupDestination() ?? '', 'https://wordpress.com' );
		expect( destination.pathname ).toBe( '/setup/onboarding-unified/post-checkout-onboarding' );
		expect( hasTransferIntent( destination.searchParams.get( 'transfer_intent' ) ) ).toBe( true );
	} );
} );
