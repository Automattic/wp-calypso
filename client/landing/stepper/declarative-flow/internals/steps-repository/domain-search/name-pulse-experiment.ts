import { isOnboardingFlow } from '@automattic/onboarding';
import { useExperiment } from 'calypso/lib/explat';

const EXPERIMENT_NAME = 'calypso_signup_onboarding_domain_search_name_pulse_202612';

const VARIATIONS = [ 'control', 'name_pulse', 'name_pulse_select' ] as const;

export type NamePulseVariation = ( typeof VARIATIONS )[ number ];

/**
 * Assigns the experiment that shows onboarding users the Name Pulse results instead of the
 * classic results page. Other flows that use the domain search step always get control and
 * are never assigned.
 */
export const useNamePulseExperiment = (
	flow: string | null
): { isLoading: boolean; variation: NamePulseVariation } => {
	const [ isLoading, assignment ] = useExperiment( EXPERIMENT_NAME, {
		isEligible: isOnboardingFlow( flow ),
	} );

	return {
		isLoading,
		variation: VARIATIONS.find( ( name ) => name === assignment?.variationName ) ?? 'control',
	};
};
