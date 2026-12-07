import { isAutomatticianQuery } from '@automattic/api-queries';
import config from '@automattic/calypso-config';
import { useQuery } from '@tanstack/react-query';
import { DESIGN_CANDIDATES_FLAG } from 'calypso/landing/stepper/utils/build-wow';

/**
 * The query arg that turns off the design picker of an Automattician for one
 * build-wow run while the flag is off: `?design_picker=0`. Without it, the
 * site-spec step asks for the picker, so every Automattician gets it.
 */
export const DESIGN_PICKER_QUERY_ARG = 'design_picker';

/**
 * Whether build-wow shows the design picker and sends the pick: with the flag
 * `site-spec/design-candidates`, or when `requested` and the user is an
 * Automattician. `isLoading` is true while that check runs.
 * @param requested Whether the page asked for the picker without the flag.
 */
export function useDesignCandidatesEnabled( requested: boolean ): {
	isEnabled: boolean;
	isLoading: boolean;
} {
	const isFlagEnabled = config.isEnabled( DESIGN_CANDIDATES_FLAG );
	const checksAutomattician = requested && ! isFlagEnabled;
	const { data: isAutomattician = false, isLoading } = useQuery( {
		...isAutomatticianQuery(),
		enabled: checksAutomattician,
		// The step waits on this check, so a failure turns the picker off at once.
		retry: false,
	} );

	return {
		isEnabled: isFlagEnabled || ( checksAutomattician && isAutomattician ),
		isLoading: checksAutomattician && isLoading,
	};
}
