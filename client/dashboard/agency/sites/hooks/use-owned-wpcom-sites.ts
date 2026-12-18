import { activeAgencyQuery, agencyProductsQuery } from '@automattic/api-queries';
import { useQuery } from '@tanstack/react-query';
import { useMemo } from 'react';
import {
	agencyLicensesQuery,
	countOwnedWpcomSites,
	getWpcomBusinessPlan,
} from '../../hosting/utils/wpcom-hosting';
import { useMarketplaceType } from '../../referral-mode/hooks/use-marketplace-type';
import type { MarketplaceType } from '../../referral-mode/hooks/use-marketplace-type';

/**
 * How many WordPress.com Business sites the agency pays for today. They raise the
 * volume tier of new sites, so the cart and the Hosting page both need the
 * same number. Referrals never count what the agency owns. Follows the current
 * marketplace mode, or `type` for a page that belongs to one mode whatever the
 * toggle says.
 */
export function useOwnedWpcomSites( type?: MarketplaceType ) {
	const { marketplaceType: currentType } = useMarketplaceType();
	const marketplaceType = type ?? currentType;
	const { data: agency } = useQuery( activeAgencyQuery() );
	const agencyId = agency?.id ?? 0;

	const { data: products } = useQuery( agencyProductsQuery( agencyId ) );
	const { data: licenses, isFetched } = useQuery( {
		...agencyLicensesQuery( agencyId ),
		enabled: agencyId > 0,
	} );

	const plan = useMemo( () => getWpcomBusinessPlan( products ?? [] ), [ products ] );
	const ownedSites = useMemo(
		() => ( marketplaceType === 'referral' ? 0 : countOwnedWpcomSites( licenses ?? [], plan ) ),
		[ licenses, plan, marketplaceType ]
	);

	// Referrals don't wait on the licenses: nothing owned ever counts.
	return { ownedSites, isReady: marketplaceType === 'referral' || isFetched };
}
