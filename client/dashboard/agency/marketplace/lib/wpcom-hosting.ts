import {
	JetpackLicenseFilter,
	JetpackLicenseSortDirection,
	JetpackLicenseSortField,
} from '@automattic/api-core';
import { jetpackAgencyLicensesQuery } from '@automattic/api-queries';
import type { AgencyProduct, JetpackLicense } from '@automattic/api-core';

export const WPCOM_HOSTING_FAMILY_SLUG = 'wpcom-hosting';
export const PRESSABLE_HOSTING_FAMILY_SLUG = 'pressable-hosting';
// TODO: The Personal and Premium slugs are pending confirmation from the products API (A4A-4134).
export const WPCOM_PERSONAL_PLAN_SLUG = 'wpcom-hosting-personal';
export const WPCOM_PREMIUM_PLAN_SLUG = 'wpcom-hosting-premium';
export const WPCOM_BUSINESS_PLAN_SLUG = 'wpcom-hosting-business';
export const WPCOM_CREATOR_PLAN_SLUG = WPCOM_BUSINESS_PLAN_SLUG;

/** The order the Hosting page offers the WordPress.com plans in. */
const WPCOM_PLAN_ORDER = [
	WPCOM_PERSONAL_PLAN_SLUG,
	WPCOM_PREMIUM_PLAN_SLUG,
	WPCOM_BUSINESS_PLAN_SLUG,
];

const LICENSES_STALE_TIME = 5 * 60 * 1000;

/**
 * Every live license the agency holds, newest first. The owned WordPress.com
 * sites are counted from it, so the routes that show the cart prefetch it.
 */
export const agencyLicensesQuery = ( agencyId: number ) => ( {
	...jetpackAgencyLicensesQuery( agencyId, {
		filter: JetpackLicenseFilter.NotRevoked,
		sortField: JetpackLicenseSortField.IssuedAt,
		sortDirection: JetpackLicenseSortDirection.Descending,
	} ),
	staleTime: LICENSES_STALE_TIME,
} );

/** The WordPress.com plans sold on the Hosting page, cheapest first; plans the order doesn't know come last. */
export function getWpcomPlans( products: AgencyProduct[] ): AgencyProduct[] {
	const rank = ( product: AgencyProduct ) => {
		const index = WPCOM_PLAN_ORDER.indexOf( product.slug );
		return index === -1 ? WPCOM_PLAN_ORDER.length : index;
	};
	return products
		.filter( ( product ) => product.family_slug === WPCOM_HOSTING_FAMILY_SLUG )
		.sort( ( a, b ) => rank( a ) - rank( b ) );
}

/**
 * The WordPress.com Business plan: the one with volume tiers, whose owned sites
 * count towards the discount and which development sites launch on. Falls
 * back to the first plan of the family.
 */
export function getWpcomBusinessPlan( products: AgencyProduct[] ): AgencyProduct | undefined {
	const plans = getWpcomPlans( products );
	return plans.find( ( product ) => product.slug === WPCOM_BUSINESS_PLAN_SLUG ) ?? plans[ 0 ];
}

const matchesProduct = ( license: JetpackLicense, product: AgencyProduct | undefined ) =>
	!! product &&
	( license.product_id === product.product_id ||
		license.product_id === product.monthly_product_id ||
		license.product_id === product.yearly_product_id );

const isDevSiteLicense = ( license: JetpackLicense ) => license.meta?.a4a_is_dev_site === '1';

// Sites the agency pays for itself: referred sites and free development
// sites don't count towards the volume discount.
export function countOwnedWpcomSites(
	licenses: JetpackLicense[],
	plan: AgencyProduct | undefined
): number {
	return licenses.filter(
		( license ) =>
			matchesProduct( license, plan ) && ! license.referral && ! isDevSiteLicense( license )
	).length;
}
