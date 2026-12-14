import { isOnboardingFlow } from '@automattic/onboarding';
import { useExperiment } from 'calypso/lib/explat';

const EXPERIMENT_NAME = 'calypso_signup_onboarding_domain_skip_step_202612';

/**
 * Assigns the onboarding domain search skip-step experiment, which offers a skip control
 * before the user has searched. Other flows that use the domain search step are never assigned.
 */
export const useDomainSearchSkipStepExperiment = ( flow: string | null ): boolean => {
	const [ isLoading, assignment ] = useExperiment( EXPERIMENT_NAME, {
		isEligible: isOnboardingFlow( flow ),
	} );

	return ! isLoading && assignment?.variationName === 'treatment';
};
