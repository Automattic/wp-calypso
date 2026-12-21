import { userPreferenceOptimisticMutation } from '@automattic/api-queries';
import { useMutation } from '@tanstack/react-query';
import { useAnalytics } from '../../../../app/analytics';
import { FreePlanTrialNotice } from '../../../../components/free-plan-trial-notice';
import { FREE_PLAN_TRIAL_DAYS } from '../../constants';
import { getFreePlanTrialUrl } from '../../utils/trial-url';
import type { FreePlanTrialSurface } from '../../../../components/free-plan-trial-notice';
import type { Site } from '@automattic/api-core';

/**
 * The trial offer on a Dashboard page. Closing it hides it on every page of
 * the site for good. Whether to show it is the caller's call, through
 * `useShouldShowFreePlanTrialOffer()`.
 */
export function FreePlanTrialOfferNotice( {
	site,
	surface,
	isDismissible = true,
}: {
	site: Site;
	surface: FreePlanTrialSurface;
	isDismissible?: boolean;
} ) {
	const { recordTracksEvent } = useAnalytics();
	const { mutate: dismiss } = useMutation(
		userPreferenceOptimisticMutation( `free-plan-trial-offer-dismissed-${ site.ID }` )
	);

	return (
		<FreePlanTrialNotice
			surface={ surface }
			trialDays={ FREE_PLAN_TRIAL_DAYS }
			startTrialUrl={ getFreePlanTrialUrl( { siteSlug: site.slug, surface } ) }
			onClose={ isDismissible ? () => dismiss( new Date().toISOString() ) : undefined }
			recordTracksEvent={ recordTracksEvent }
		/>
	);
}
