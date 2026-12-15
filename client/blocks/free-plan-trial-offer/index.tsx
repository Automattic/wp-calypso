import { useEffect, useState } from 'react';
import { FreePlanTrialNotice } from 'calypso/dashboard/components/free-plan-trial-notice';
import { FREE_PLAN_TRIAL_DAYS } from 'calypso/dashboard/sites/free-plan-trial/constants';
import { useFreePlanTrialOffer } from 'calypso/dashboard/sites/free-plan-trial/hooks/use-free-plan-trial-offer';
import { getFreePlanTrialUrl } from 'calypso/dashboard/sites/free-plan-trial/utils/trial-url';
import { recordTracksEvent } from 'calypso/lib/analytics/tracks';
import { useSelector } from 'calypso/state';
import { getCurrentUserDate } from 'calypso/state/current-user/selectors';
import { useAsyncPreference } from 'calypso/state/preferences/use-async-preference';
import { getSite } from 'calypso/state/sites/selectors';
import type { FreePlanTrialSurface } from 'calypso/dashboard/components/free-plan-trial-notice';
import type { ReactNode } from 'react';

/**
 * Shows the Free plan trial offer in place of a page's own upgrade nudge, for
 * users in the experiment's treatment, and the nudge for everyone else.
 */
export default function FreePlanTrialOfferSlot( {
	siteId,
	surface,
	fallback,
}: {
	siteId: number | null;
	surface: FreePlanTrialSurface;
	fallback: ReactNode;
} ) {
	const site = useSelector( ( state ) => ( siteId ? getSite( state, siteId ) : null ) );
	const accountCreatedAt = useSelector( getCurrentUserDate ) as string | undefined;
	const offer = useFreePlanTrialOffer( {
		isFreePlan: site?.plan?.is_free,
		canManageSite: site?.capabilities?.manage_options,
		isA4ADevSite: site?.is_a4a_dev_site,
		isStagingSite: site?.is_wpcom_staging_site,
		hadTrial: site
			? Boolean( site.was_migration_trial || site.was_hosting_trial || site.was_ecommerce_trial )
			: undefined,
		accountCreatedAt,
	} );

	if ( ! offer.isEligible || ! site?.slug ) {
		return <>{ fallback }</>;
	}

	return (
		<EligibleFreePlanTrialOfferSlot
			siteId={ site.ID }
			siteSlug={ site.slug }
			surface={ surface }
			isLoading={ offer.isLoading }
			isTreatment={ offer.variation === 'treatment' }
			fallback={ fallback }
		/>
	);
}

/**
 * While the assignment or the dismissal is on its way it shows neither, so the
 * nudge doesn't flash before the offer replaces it. After the offer is closed
 * it shows neither until the next page load.
 */
function EligibleFreePlanTrialOfferSlot( {
	siteId,
	siteSlug,
	surface,
	isLoading,
	isTreatment,
	fallback,
}: {
	siteId: number;
	siteSlug: string;
	surface: FreePlanTrialSurface;
	isLoading: boolean;
	isTreatment: boolean;
	fallback: ReactNode;
} ) {
	const [ dismissedAt, setDismissedAt ] = useAsyncPreference< string >( {
		defaultValue: '',
		preferenceName: `free-plan-trial-offer-dismissed-${ siteId }`,
	} );
	const isShown = isTreatment && ! isLoading && dismissedAt !== 'none' && ! dismissedAt;
	const [ wasShown, setWasShown ] = useState( false );

	useEffect( () => {
		if ( isShown ) {
			setWasShown( true );
		}
	}, [ isShown ] );

	if ( isShown ) {
		return (
			<FreePlanTrialNotice
				surface={ surface }
				trialDays={ FREE_PLAN_TRIAL_DAYS }
				startTrialUrl={ getFreePlanTrialUrl( {
					siteSlug,
					surface,
					returnTo: window.location.href,
				} ) }
				onClose={ () => setDismissedAt( new Date().toISOString() ) }
				recordTracksEvent={ recordTracksEvent }
			/>
		);
	}

	if ( isLoading || dismissedAt === 'none' || wasShown ) {
		return null;
	}

	return <>{ fallback }</>;
}
