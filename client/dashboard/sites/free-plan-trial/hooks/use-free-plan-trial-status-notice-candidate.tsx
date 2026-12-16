import {
	siteBySlugQuery,
	sitePurchasesQuery,
	userPreferenceOptimisticMutation,
	userPreferenceQuery,
} from '@automattic/api-queries';
import { useMutation, useQuery } from '@tanstack/react-query';
import { useRouterState } from '@tanstack/react-router';
import { useAnalytics } from '../../../app/analytics';
import { useIntlLocale } from '../../../app/locale';
import { pickSitewideExpiryPurchase } from '../../../components/plan-expiry-notice';
import { getPurchaseSettingsUrl } from '../../../utils/site-url';
import { PURCHASES_STALE_TIME } from '../../site-expiry-notice/hooks/use-site-expiry-notice';
import { FreePlanTrialStatusNotice } from '../components/free-plan-trial-status-notice';
import { getFreePlanTrialStage, isSiteOnFreePlanTrial } from '../utils/trial-stage';
import type { FreePlanTrialStage } from '../utils/trial-stage';
import type { ReactNode } from 'react';

/** `siteRoute`'s id in `app-dotcom/routes/sites/site/route.tsx`; every site page's route id starts with it. */
const SITE_ROUTE_ID = '/sites/$siteSlug';

export interface FreePlanTrialStatusNoticeCandidate {
	node: ReactNode;
	/** In the trial's last days the first payment is close, so it outranks the page's own notices. */
	isUrgent: boolean;
}

/**
 * The trial notice as an arbiter candidate, or null off site pages, for a site
 * that isn't on a Free plan trial, and once the user has closed the notice for
 * the trial's current stage. The site route's loader has already fetched the
 * purchases (`ensureSiteExpiryNoticeData`) and the preferences, so the answer
 * is known on the page's first render.
 */
export function useFreePlanTrialStatusNoticeCandidate(): FreePlanTrialStatusNoticeCandidate | null {
	const siteSlug = useRouterState( {
		select: ( routerState ) => {
			const leaf = routerState.matches.at( -1 );
			const routeId = leaf?.routeId ?? '';
			const isSitePage = routeId === SITE_ROUTE_ID || routeId.startsWith( SITE_ROUTE_ID + '/' );
			return isSitePage
				? ( ( ( leaf?.params ?? {} ) as { siteSlug?: string } ).siteSlug ?? '' )
				: '';
		},
	} );
	const { data: site } = useQuery( {
		...siteBySlugQuery( siteSlug ),
		enabled: siteSlug !== '',
	} );
	const isOnTrial = !! site && isSiteOnFreePlanTrial( site );
	const siteId = site?.ID ?? 0;

	const { data: purchases } = useQuery( {
		...sitePurchasesQuery( siteId ),
		enabled: isOnTrial,
		staleTime: PURCHASES_STALE_TIME,
	} );
	const { data: dismissedStage } = useQuery( {
		...userPreferenceQuery( `free-plan-trial-notice-dismissed-${ siteId }` ),
		enabled: isOnTrial,
	} );

	const purchase = isOnTrial && purchases ? pickSitewideExpiryPurchase( purchases ) : null;
	const stage = purchase ? getFreePlanTrialStage( purchase ) : null;

	if ( ! purchase || ! stage || stage === dismissedStage ) {
		return null;
	}

	return {
		isUrgent: stage === 'ending-soon',
		node: (
			<CandidateNotice
				siteId={ siteId }
				stage={ stage }
				planName={ site?.plan?.product_name_short || purchase.product_name }
				trialEndDate={ purchase.expiry_date }
				manageTrialUrl={ getPurchaseSettingsUrl( purchase ) }
			/>
		),
	};
}

/**
 * Saves the dismissal for the trial's current stage, so the notice stays
 * closed until the next stage begins.
 */
function CandidateNotice( {
	siteId,
	stage,
	...props
}: {
	siteId: number;
	stage: FreePlanTrialStage;
	planName: string;
	trialEndDate: string;
	manageTrialUrl: string;
} ) {
	const locale = useIntlLocale();
	const { recordTracksEvent } = useAnalytics();
	const { mutate: dismiss } = useMutation(
		userPreferenceOptimisticMutation( `free-plan-trial-notice-dismissed-${ siteId }` )
	);

	return (
		<FreePlanTrialStatusNotice
			{ ...props }
			stage={ stage }
			locale={ locale }
			recordTracksEvent={ recordTracksEvent }
			onClose={ () => dismiss( stage ) }
		/>
	);
}
