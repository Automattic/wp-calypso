import { isEnabled } from '@automattic/calypso-config';
import { useEffect, useState } from 'react';
import { useSelector } from 'react-redux';
import { useExperiment } from 'calypso/lib/explat';
import { isUserLoggedIn } from 'calypso/state/current-user/selectors';

export const TRY_THIS_THEME_EXPERIMENT = 'wpcom_themes_try_this_theme_logged_out';

export interface TryThisThemeExperiment {
	/** Whether the assignment is still loading. Only ever true for an eligible visitor. */
	isLoading: boolean;
	/** Whether the visitor gets "Try this theme" in place of Preview and Get started. */
	isTreatment: boolean;
}

/**
 * Whether a logged-out visitor to the theme showcase gets "Try this theme": one button that makes
 * them a site of their own with the theme active, in place of Preview and Get started.
 *
 * Only logged-out visitors are eligible, and only with the `themes/try-this-theme` flag on. Anyone
 * else, and anyone the assignment fails for, gets the showcase as it is.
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

	const isEligible = isMounted && isEnabled( 'themes/try-this-theme' ) && ! isLoggedIn;
	const [ isLoading, assignment ] = useExperiment( TRY_THIS_THEME_EXPERIMENT, { isEligible } );

	return {
		isLoading: isEligible && isLoading,
		isTreatment: isEligible && ! isLoading && assignment?.variationName === 'treatment',
	};
}
