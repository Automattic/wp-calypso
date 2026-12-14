import { isEnabled } from '@automattic/calypso-config';
import { isOnboardingFlow } from '@automattic/onboarding';
import { useExperiment } from 'calypso/lib/explat';

const EXPERIMENT_NAME = 'calypso_signup_onboarding_domain_skip_step_202612';

/**
 * Assigns the onboarding domain search skip-step experiment, which offers a skip control
 * before the user has searched. Other flows that use the domain search step are never assigned.
 *
 * Preview the treatment without an assignment with `?flags=domain-search/onboarding-skip-step`.
 */
export const useDomainSearchSkipStepExperiment = ( flow: string | null ): boolean => {
	const isEligible = isOnboardingFlow( flow );
	const [ isLoading, assignment ] = useExperiment( EXPERIMENT_NAME, { isEligible } );

	if ( isEligible && isEnabled( 'domain-search/onboarding-skip-step' ) ) {
		return true;
	}

	return ! isLoading && assignment?.variationName === 'treatment';
};
