import { useMemo } from 'react';
import { useFetchManagedSites } from '../../woopayments/components/add-woopayments-to-site/use-fetch-managed-sites';
import type { ManagedSite } from '../types';

export function useManagedSites( agencyId: number ) {
	const { items, isLoading } = useFetchManagedSites( agencyId );
	const sites = useMemo(
		() =>
			items.map( ( { rawSite } ): ManagedSite => ( {
				blogId: rawSite.blog_id,
				siteUrl: rawSite.url,
			} ) ),
		[ items ]
	);

	return { sites, isLoading };
}
