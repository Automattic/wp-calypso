import { sitePurchasesQuery } from '@automattic/api-queries';
import { useQuery } from '@tanstack/react-query';
import { useSelector } from 'calypso/state';
import { getSitePlan } from 'calypso/state/sites/selectors';
import isCurrentPlanPaid from 'calypso/state/sites/selectors/is-current-plan-paid';

/**
 * The WordPress.com user ID of the account that bought the site's plan, or null
 * when the site has no paid plan or its purchase can't be read.
 */
export function usePlanOwnerId( siteId: number | null | undefined ): number | null {
	const plan = useSelector( ( state ) => getSitePlan( state, siteId ?? null ) );
	const hasPaidPlan = useSelector( ( state ) => !! isCurrentPlanPaid( state, siteId ?? 0 ) );

	const { data: purchases } = useQuery( {
		...sitePurchasesQuery( siteId ?? 0 ),
		enabled: Boolean( siteId ) && hasPaidPlan,
	} );

	if ( ! hasPaidPlan || ! plan ) {
		return null;
	}

	// A lapsed purchase of the same plan, possibly by another user, stays listed.
	const planPurchase = purchases?.find(
		( purchase ) =>
			purchase.is_plan &&
			purchase.product_slug === plan.product_slug &&
			purchase.subscription_status === 'active'
	);

	return planPurchase?.user_id || null;
}
