import { useMemo } from 'react';
import { useSelector } from 'calypso/state';
import hasGravatarDomainQueryParam from 'calypso/state/selectors/has-gravatar-domain-query-param';
import {
	getIsOnboardingAffiliateFlow,
	getIsOnboardingUnifiedFlow,
} from 'calypso/state/signup/flow/selectors';
import type { CheckoutSignupFlow } from './src/hooks/use-checkout-host';

function getStepsFromQuery( query: URLSearchParams ): CheckoutSignupFlow[ 'steps' ] {
	const current = Number( query.get( 'steps_current' ) );
	const total = Number( query.get( 'steps_total' ) );
	const isValid =
		Number.isInteger( current ) &&
		current > 0 &&
		Number.isInteger( total ) &&
		total > 0 &&
		current <= total;
	return isValid ? { current, total } : null;
}

/**
 * Returns the `signupFlow` a Calypso host gives checkout: what the checkout
 * URL's `flow`, `signup` and `steps_current`/`steps_total` query arguments and
 * the Redux signup flow say about the flow that sent the buyer.
 */
export function useCalypsoCheckoutSignupFlow(): CheckoutSignupFlow | null {
	const isAffiliateFlow = useSelector( getIsOnboardingAffiliateFlow );
	const isUnifiedFlow = useSelector( ( state ) => getIsOnboardingUnifiedFlow( state ) );
	const search = typeof window !== 'undefined' ? window.location.search : '';

	return useMemo( () => {
		const query = new URLSearchParams( search );
		const name = query.get( 'flow' );
		const isSignup = query.get( 'signup' ) === '1';
		const steps = getStepsFromQuery( query );
		let affiliateFlow: CheckoutSignupFlow[ 'affiliateFlow' ] = null;
		if ( isAffiliateFlow ) {
			affiliateFlow = 'onboarding-affiliate';
		} else if ( isUnifiedFlow ) {
			affiliateFlow = 'onboarding-unified';
		}
		if ( ! name && ! isSignup && ! steps && ! affiliateFlow ) {
			return null;
		}
		return { name, isSignup, steps, affiliateFlow };
	}, [ search, isAffiliateFlow, isUnifiedFlow ] );
}

/**
 * Returns the `isGravatarDomain` a Calypso host gives checkout: whether the
 * page's `isGravatarDomain` query argument asks for Gravatar's branding.
 */
export function useCalypsoIsGravatarDomain(): boolean {
	return useSelector( hasGravatarDomainQueryParam );
}
