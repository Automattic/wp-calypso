import { userPurchasesQuery } from '@automattic/api-queries';
import { isStudentPlan } from '@automattic/calypso-products';
import { useQuery } from '@tanstack/react-query';
import type { Purchase } from '@automattic/api-core';

export type StudentPlanSite = {
	domain: string;
	slug: string;
};

const findStudentPlanSite = ( purchases: Purchase[] ): StudentPlanSite | null => {
	const purchase = purchases.find(
		( { product_slug, subscription_status } ) =>
			isStudentPlan( product_slug ) && subscription_status === 'active'
	);

	return purchase ? { domain: purchase.domain, slug: purchase.site_slug } : null;
};

/**
 * The site that holds the account's active Student plan, or null while loading, when the
 * purchases can't be read, or when none is found.
 */
export const useStudentPlanSite = ( enabled: boolean ): StudentPlanSite | null => {
	const { data } = useQuery( {
		...userPurchasesQuery(),
		select: findStudentPlanSite,
		enabled,
	} );

	return data ?? null;
};
