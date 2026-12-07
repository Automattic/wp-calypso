import { isAutomatticianQuery } from '@automattic/api-queries';
import config from '@automattic/calypso-config';
import { useQuery } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { DESIGN_CANDIDATES_FLAG } from 'calypso/landing/stepper/utils/build-wow';

/**
 * The query arg that turns off the design picker of an Automattician for one
 * build-wow run while the flag is off: `?design_picker=0`. Without it, the
 * site-spec step asks for the picker, so every Automattician gets it.
 */
export const DESIGN_PICKER_QUERY_ARG = 'design_picker';

/**
 * How long the step waits for the Automattician check. After it, the interview starts with the
 * picker off, so a slow check does not hold every customer on the loading screen.
 */
export const AUTOMATTICIAN_CHECK_DEADLINE_MS = 3000;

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
		// The step shows its loading screen in place of the widget while the check loads, so the
		// check must not run again during the interview.
		refetchOnWindowFocus: false,
		refetchOnReconnect: false,
	} );
	const isWaiting = checksAutomattician && isLoading;
	const [ isTimedOut, setIsTimedOut ] = useState( false );
	useEffect( () => {
		if ( ! isWaiting ) {
			return;
		}
		const timer = setTimeout( () => setIsTimedOut( true ), AUTOMATTICIAN_CHECK_DEADLINE_MS );
		return () => clearTimeout( timer );
	}, [ isWaiting ] );

	return {
		isEnabled: isFlagEnabled || ( checksAutomattician && ! isTimedOut && isAutomattician ),
		isLoading: isWaiting && ! isTimedOut,
	};
}
