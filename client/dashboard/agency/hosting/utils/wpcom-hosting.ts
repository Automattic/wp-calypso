import {
	JetpackLicenseFilter,
	JetpackLicenseSortDirection,
	JetpackLicenseSortField,
} from '@automattic/api-core';
import { jetpackAgencyLicensesQuery } from '@automattic/api-queries';
import { isEnabled } from '@automattic/calypso-config';
import type { AgencyProduct, JetpackLicense } from '@automattic/api-core';

export const WPCOM_HOSTING_FAMILY_SLUG = 'wpcom-hosting';
export const PRESSABLE_HOSTING_FAMILY_SLUG = 'pressable-hosting';
export const WPCOM_PERSONAL_PLAN_SLUG = 'wpcom-hosting-personal';
export const WPCOM_PREMIUM_PLAN_SLUG = 'wpcom-hosting-premium';
export const WPCOM_BUSINESS_PLAN_SLUG = 'wpcom-hosting-business';
export const WPCOM_CREATOR_PLAN_SLUG = WPCOM_BUSINESS_PLAN_SLUG;

/** The WordPress.com plans the Hosting page sells, cheapest first. The family also holds plans it doesn't, such as Commerce. */
const WPCOM_PLAN_SLUGS = [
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

/** The WordPress.com plans sold on the Hosting page, cheapest first: Business only until the plan choice is on. */
export function getWpcomPlans( products: AgencyProduct[] ): AgencyProduct[] {
	const slugs = isEnabled( 'a4a/wpcom-plan-choice' )
		? WPCOM_PLAN_SLUGS
		: [ WPCOM_BUSINESS_PLAN_SLUG ];
	return slugs.flatMap( ( slug ) =>
		products.filter(
			( product ) => product.family_slug === WPCOM_HOSTING_FAMILY_SLUG && product.slug === slug
		)
	);
}

/**
 * The WordPress.com Business plan: the one with volume tiers, whose owned sites
 * count towards the discount and which development sites launch on.
 */
export function getWpcomBusinessPlan( products: AgencyProduct[] ): AgencyProduct | undefined {
	return products.find(
		( product ) =>
			product.family_slug === WPCOM_HOSTING_FAMILY_SLUG && product.slug === WPCOM_BUSINESS_PLAN_SLUG
	);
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
