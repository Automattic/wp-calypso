/**
 * @vitest-environment jsdom
 */
import { vi } from 'vitest';
import { retrieveSignupDestination } from 'calypso/signup/storageUtils';
import onboardingUnified from '../flows/onboarding-unified/onboarding-unified';
import { STEPS } from '../internals/steps';
import { hasTransferIntent } from '../internals/steps-repository/post-checkout/transfer-intent';
import { renderFlow } from './helpers';

const originalLocation = window.location;

describe( 'Onboarding Unified Flow', () => {
	beforeAll( () => {
		Object.defineProperty( window, 'location', {
			value: {
				assign: vi.fn(),
				replace: vi.fn(),
				pathname: '/setup/onboarding-unified/plans',
				search: '',
				href: 'https://wordpress.com/setup/onboarding-unified/plans',
				origin: 'https://wordpress.com',
			},
		} );
	} );

	afterAll( () => {
		Object.defineProperty( window, 'location', { value: originalLocation } );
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
