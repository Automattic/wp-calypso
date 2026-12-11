import { sitePurchasesQuery } from '@automattic/api-queries';
import { useQuery } from '@tanstack/react-query';
import { useSelector } from 'calypso/state';
import { getSitePlan } from 'calypso/state/sites/selectors';

/**
 * The WordPress.com user ID of the account that bought the site's plan, or null
 * when the site has no paid plan or its purchase can't be read.
 */
export function usePlanOwnerId( siteId: number | null | undefined ): number | null {
	const plan = useSelector( ( state ) => getSitePlan( state, siteId ?? null ) );
	const hasPaidPlan = !! plan && ! plan.is_free;

	const { data: purchases } = useQuery( {
		...sitePurchasesQuery( siteId ?? 0 ),
		enabled: Boolean( siteId ) && hasPaidPlan,
	} );

	if ( ! hasPaidPlan ) {
		return null;
	}

	const planPurchase = purchases?.find(
		( purchase ) => purchase.is_plan && purchase.product_slug === plan.product_slug
	);

	return planPurchase?.user_id || null;
}
