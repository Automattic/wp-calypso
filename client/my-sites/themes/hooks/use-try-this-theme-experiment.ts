import { isEnabled } from '@automattic/calypso-config';
import { useEffect, useState } from 'react';
import { useSelector } from 'react-redux';
import { useExperiment } from 'calypso/lib/explat';
import { isUserLoggedIn } from 'calypso/state/current-user/selectors';

export const TRY_THIS_THEME_LOGGED_OUT_EXPERIMENT = 'wpcom_themes_try_this_theme_logged_out';
export const TRY_THIS_THEME_LOGGED_IN_EXPERIMENT = 'wpcom_themes_try_this_theme_logged_in';

export interface TryThisThemeExperiment {
	/** Whether the assignment is still loading. Only ever true for an eligible visitor. */
	isLoading: boolean;
	/** Whether the visitor gets "Try this theme": a site of their own with the theme active to try. */
	isTreatment: boolean;
	/**
	 * The visitor's arm, `treatment` or `control`, once ExPlat assigns them one; null for a visitor
	 * who is not in the experiment (a null variation) or not yet assigned.
	 */
	arm: TryThisThemeArm | null;
}

export type TryThisThemeArm = 'treatment' | 'control';

/**
 * Whether a visitor to the theme showcase gets "Try this theme": a new site with the theme active
 * that they can look around before buying, in place of the theme's demo.
 *
 * Logged-out visitors and logged-in users are assigned in separate experiments, since they start
 * from different places and are measured on different things: logged-out visitors on signing up,
 * logged-in users on buying a new site without fewer activations on the sites they have. What each
 * of them is offered is up to the sheet and the showcase.
 *
 * Only with the `themes/try-this-theme` flag on. Anyone else, and anyone the assignment fails for,
 * gets the showcase as it is.
 *
 * The showcase and the theme sheet are server-rendered for logged-out visitors, where ExPlat has no
 * assignment, so the visitor is only asked about once the page has mounted: the server render and
 * the first browser render agree, both without it.
 * @returns The visitor's assignment.
 */
export function useTryThisThemeExperiment(): TryThisThemeExperiment {
	const isLoggedIn = useSelector( isUserLoggedIn );
	const [ isMounted, setIsMounted ] = useState( false );
	useEffect( () => setIsMounted( true ), [] );

	const isEligible = isMounted && isEnabled( 'themes/try-this-theme' );
	const loggedOut = useExperiment( TRY_THIS_THEME_LOGGED_OUT_EXPERIMENT, {
		isEligible: isEligible && ! isLoggedIn,
	} );
	const loggedIn = useExperiment( TRY_THIS_THEME_LOGGED_IN_EXPERIMENT, {
		isEligible: isEligible && isLoggedIn,
	} );
	const [ isLoading, assignment ] = isLoggedIn ? loggedIn : loggedOut;

	const isAssigned = isEligible && ! isLoading;
	const variationName = isAssigned ? assignment?.variationName : null;
	const isTreatment = variationName === 'treatment';
	// Only a visitor ExPlat put in an arm. A null variation is someone outside the experiment (not
	// running, ramped down, or the assignment failed): they see control, but aren't in it.
	const arm: TryThisThemeArm | null =
		variationName === 'treatment' || variationName === 'control' ? variationName : null;

	return {
		isLoading: isEligible && isLoading,
		isTreatment,
		arm,
	};
}
