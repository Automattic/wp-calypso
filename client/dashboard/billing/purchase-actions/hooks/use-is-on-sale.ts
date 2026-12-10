import { productsQuery } from '@automattic/api-queries';
import { useQuery } from '@tanstack/react-query';
import type { Purchase } from '@automattic/api-core';

/**
 * Whether a product is on sale, `undefined` until known. Fetched only for Jetpack purchases.
 */
export function useIsOnSale(
	purchase: Purchase
): ( ( productSlug: string ) => boolean ) | undefined {
	const { data, isError, isFetching } = useQuery( {
		...productsQuery(),
		enabled: purchase.is_jetpack_plan_or_product,
	} );
	// Stale data, kept while refreshing or after a failed refresh, may predate the launch.
	if ( ! data || isError || isFetching ) {
		return undefined;
	}
	return ( productSlug ) => data[ productSlug ]?.available === true;
}
