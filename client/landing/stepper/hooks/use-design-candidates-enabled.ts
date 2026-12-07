import { isAutomatticianQuery } from '@automattic/api-queries';
import config from '@automattic/calypso-config';
import { useQuery } from '@tanstack/react-query';
import { useEffect, useLayoutEffect, useState } from 'react';
import { DESIGN_CANDIDATES_FLAG } from 'calypso/landing/stepper/utils/build-wow';

/**
 * The query arg that turns off the design picker of an Automattician for one
 * build-wow run while the flag is off: `?design_picker=0`. Without it, the
 * site-spec step asks for the picker, so every Automattician gets it.
 */
export const DESIGN_PICKER_QUERY_ARG = 'design_picker';

/**
 * How long the site-spec step waits for the Automattician check. After it, the interview starts
 * with the picker off, so a slow check does not hold every customer on the loading screen.
 */
export const AUTOMATTICIAN_CHECK_DEADLINE_MS = 3000;

/**
 * Whether build-wow shows the design picker and sends the pick: with the flag
 * `site-spec/design-candidates`, or when `requested` and the user is an
 * Automattician. `isLoading` is true while that check runs, also while its
 * request waits for the network.
 *
 * With `deadlineMs`, the hook waits at most that long, and its first answer is
 * final: a late answer, a resumed request or a new fetch does not change it.
 * The site-spec step starts its widget once, so it needs a final answer.
 * @param requested Whether the page asked for the picker without the flag.
 * @param deadlineMs How long to wait for the check before the answer is "no".
 */
export function useDesignCandidatesEnabled(
	requested: boolean,
	deadlineMs?: number
): {
	isEnabled: boolean;
	isLoading: boolean;
} {
	const isFlagEnabled = config.isEnabled( DESIGN_CANDIDATES_FLAG );
	const checksAutomattician = requested && ! isFlagEnabled;
	const { data: isAutomattician = false, isPending } = useQuery( {
		...isAutomatticianQuery(),
		enabled: checksAutomattician,
		// The step waits on this check, so a failure turns the picker off at once.
		retry: false,
		// The site-spec step shows its loading screen in place of the widget while the check
		// loads, so the check must not run again during the interview.
		refetchOnWindowFocus: false,
		refetchOnReconnect: false,
	} );
	// `isPending` also covers a request that waits for the network.
	const isChecking = checksAutomattician && isPending;
	const hasDeadline = deadlineMs !== undefined;
	const [ finalAnswer, setFinalAnswer ] = useState< boolean | null >( null );

	// A layout effect records the answer before the browser paints, so the deadline timer cannot
	// replace an answer that the step already used.
	useLayoutEffect( () => {
		if ( hasDeadline && checksAutomattician && ! isPending ) {
			setFinalAnswer( ( answer ) => answer ?? isAutomattician );
		}
	}, [ hasDeadline, checksAutomattician, isPending, isAutomattician ] );

	useEffect( () => {
		if ( ! hasDeadline || ! isChecking || finalAnswer !== null ) {
			return;
		}
		const timer = setTimeout( () => setFinalAnswer( ( answer ) => answer ?? false ), deadlineMs );
		return () => clearTimeout( timer );
	}, [ hasDeadline, isChecking, finalAnswer, deadlineMs ] );

	if ( hasDeadline && finalAnswer !== null ) {
		return {
			isEnabled: isFlagEnabled || ( checksAutomattician && finalAnswer ),
			isLoading: false,
		};
	}

	return {
		isEnabled: isFlagEnabled || ( checksAutomattician && isAutomattician ),
		isLoading: isChecking,
	};
}
