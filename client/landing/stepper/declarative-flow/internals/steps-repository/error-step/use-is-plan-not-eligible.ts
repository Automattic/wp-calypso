import { siteAutomatedTransfersEligibilityQuery } from '@automattic/api-queries';
import { TRANSFERRING_HOSTED_SITE_FLOW } from '@automattic/onboarding';
import { useQuery } from '@tanstack/react-query';
import { useSiteQuery } from '../../../../hooks/use-site';
import { useSiteSetupError } from '../../../../hooks/use-site-setup-error';
import { hasPlanHold, PLAN_NOT_ELIGIBLE_ERROR } from '../../../../hooks/use-wait-for-atomic';

/**
 * The stored error does not survive a document load, such as coming Back from the plans page, so
 * without one the server is asked again. Its answer also reflects an upgrade made in between.
 */
export function useIsPlanNotEligible( flow: string ) {
	const { error, message } = useSiteSetupError();
	const shouldCheck = flow === TRANSFERRING_HOSTED_SITE_FLOW && ! error && ! message;

	const site = useSiteQuery( undefined, { enabled: shouldCheck } );
	const siteId = site.data?.ID ?? 0;
	const isQueryEnabled = shouldCheck && !! siteId;
	const { data, isFetchedAfterMount } = useQuery( {
		...siteAutomatedTransfersEligibilityQuery( siteId ),
		enabled: isQueryEnabled,
		refetchOnMount: 'always',
		retry: false,
	} );

	return {
		isChecking: shouldCheck && ( site.isLoading || ( isQueryEnabled && ! isFetchedAfterMount ) ),
		isPlanNotEligible:
			error === PLAN_NOT_ELIGIBLE_ERROR ||
			( isQueryEnabled && isFetchedAfterMount && !! data && hasPlanHold( data ) ),
	};
}
