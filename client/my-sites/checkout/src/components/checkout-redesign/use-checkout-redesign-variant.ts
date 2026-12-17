import config from '@automattic/calypso-config';
import { useState } from 'react';
import { useExperiment } from 'calypso/lib/explat';
import {
	canPreviewSignup,
	DOMAIN_SIGNUP_FLAG,
	CHECKOUT_REDESIGN_FLAG,
	toCheckoutRedesignVariant,
} from './variant';
import type { CheckoutRedesignPreview, CheckoutRedesignVariant } from './variant';

/**
 * Must match the ExPlat experiment exactly (and its variations, the arms'
 * names). A placeholder until the experiment exists: swap it before the flag
 * turns on.
 */
export const CHECKOUT_REDESIGN_EXPERIMENT = 'calypso_checkout_redesign_202612';

export interface CheckoutRedesign {
	variant: CheckoutRedesignVariant;
	/** Waiting on ExPlat; checkout holds its loading screen meanwhile. */
	isLoading: boolean;
	/** Where the arm came from. Only `explat` is part of the experiment. */
	source: 'flag_off' | 'pending' | 'ineligible' | 'preview' | 'not_production' | 'explat';
}

const result = (
	variant: CheckoutRedesignVariant,
	source: CheckoutRedesign[ 'source' ],
	isLoading = false
): CheckoutRedesign => ( { variant, source, isLoading } );

/**
 * Assigns eligible shoppers to control, Faster to pay or Price clarity through
 * ExPlat, and keeps the arm for the rest of checkout.
 *
 * In order: the flag (or the independent signup preview), then eligibility (decided once, when the cart and site
 * have loaded), then a preview (`preview`, which the host reads from
 * `?checkout_redesign=` outside production).
 * Only then, and only in production, is ExPlat asked: asking is what ExPlat
 * measures as exposure, so flag-off, ineligible, preview and test-environment
 * sessions never count. Outside production, a checkout without a preview is
 * control.
 *
 * The result is frozen once settled: if the arm changed mid-session, the step
 * group would remount and lose what the shopper typed.
 */
export function useCheckoutRedesignVariant( {
	isEligibilityLoading,
	isEligible,
	preview = null,
}: {
	isEligibilityLoading: boolean;
	isEligible: boolean;
	preview?: CheckoutRedesignPreview | null;
} ): CheckoutRedesign {
	const [ isFlagOn ] = useState( () => {
		if ( preview?.variant === 'single_page_signup_domains' ) {
			return config.isEnabled( DOMAIN_SIGNUP_FLAG );
		}
		return preview?.variant === 'single_page_signup'
			? canPreviewSignup()
			: config.isEnabled( CHECKOUT_REDESIGN_FLAG );
	} );
	const [ isProduction ] = useState( () => config( 'env_id' ) === 'production' );
	const [ requested ] = useState( () => ( isFlagOn ? ( preview?.variant ?? null ) : null ) );
	const [ frozenEligibility, setFrozenEligibility ] = useState< boolean | null >( null );
	const [ settled, setSettled ] = useState< CheckoutRedesign | null >( null );

	let eligibility = frozenEligibility;
	if ( isFlagOn && eligibility === null && ! isEligibilityLoading ) {
		eligibility = isEligible;
		setFrozenEligibility( isEligible );
	}

	const [ isExperimentLoading, assignment ] = useExperiment( CHECKOUT_REDESIGN_EXPERIMENT, {
		isEligible: isFlagOn && isProduction && eligibility === true && requested === null,
	} );

	if ( settled ) {
		return settled;
	}
	if ( ! isFlagOn ) {
		return result( 'control', 'flag_off' );
	}
	if ( eligibility === null ) {
		return result( 'control', 'pending' );
	}

	let next: CheckoutRedesign;
	if ( ! eligibility ) {
		next = result( 'control', 'ineligible' );
	} else if ( requested ) {
		next = result( requested, 'preview' );
	} else if ( ! isProduction ) {
		next = result( 'control', 'not_production' );
	} else if ( isExperimentLoading ) {
		return result( 'control', 'explat', true );
	} else {
		// A failed or timed-out assignment comes back as no variation: control.
		next = result( toCheckoutRedesignVariant( assignment?.variationName ), 'explat' );
	}
	setSettled( next );
	return next;
}
