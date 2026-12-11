import { __ } from '@wordpress/i18n';
import type { Site } from '@automattic/api-core';

export type SiteOfferAudience = 'free' | 'trial' | 'expired' | 'paid';

export interface SiteOfferGroup {
	title: string;
	offerIds: string[];
}

export interface SiteOffers {
	audience: SiteOfferAudience;
	/** The offer promoted in the hero. */
	featuredOfferId: string;
	groups: SiteOfferGroup[];
}

type SitePlanFields = Pick< Site, 'plan' >;

const TOP_PLAN_SLUGS = [ 'business', 'ecommerce', 'pro-plan', 'wooexpress' ];

function getAudience( site: SitePlanFields ): SiteOfferAudience {
	if ( site.plan?.expired ) {
		return 'expired';
	}
	if ( ! site.plan || site.plan.is_free ) {
		return 'free';
	}
	if ( site.plan.product_slug.includes( 'trial' ) ) {
		return 'trial';
	}
	return 'paid';
}

/**
 * What to offer for one site, from its plan. A free site is shown the free trial. A site on a
 * trial is shown ways to keep what it's trying. A paid site is shown upgrades and add-ons, and
 * skips the upgrade when it's already on a top plan.
 */
export function getSiteOffers( site: SitePlanFields ): SiteOffers {
	const audience = getAudience( site );

	if ( audience === 'free' ) {
		return {
			audience,
			featuredOfferId: 'business-trial',
			groups: [
				{
					title: __( 'Save when you upgrade' ),
					offerIds: [ 'business-40', 'premium-25', 'free-domain' ],
				},
				{ title: __( 'Make it yours' ), offerIds: [ 'pro-email', 'multi-year-55' ] },
			],
		};
	}

	// A lapsed plan: renew it, or move up instead.
	if ( audience === 'expired' ) {
		return {
			audience,
			featuredOfferId: 'renew-plan',
			groups: [
				{
					title: __( 'Or upgrade instead' ),
					offerIds: [ 'upgrade-business', 'multi-year-55' ],
				},
			],
		};
	}

	if ( audience === 'trial' ) {
		return {
			audience,
			featuredOfferId: 'business-40',
			groups: [
				{ title: __( 'Keep what you’re trying' ), offerIds: [ 'multi-year-55', 'free-domain' ] },
				{ title: __( 'Add-ons' ), offerIds: [ 'pro-email', 'backup-bundle' ] },
			],
		};
	}

	const slug = site.plan?.product_slug ?? '';
	const isTopPlan = TOP_PLAN_SLUGS.some( ( top ) => slug.includes( top ) );

	return {
		audience,
		featuredOfferId: isTopPlan ? 'pro-email' : 'upgrade-business',
		groups: [
			...( isTopPlan
				? []
				: [ { title: __( 'Upgrades' ), offerIds: [ 'upgrade-business', 'multi-year-55' ] } ] ),
			{
				title: __( 'Add-ons' ),
				offerIds: [
					...( isTopPlan ? [] : [ 'pro-email' ] ),
					'backup-bundle',
					'extra-storage',
				].filter( ( id, index, ids ) => ids.indexOf( id ) === index ),
			},
			...( isTopPlan ? [ { title: __( 'Save more' ), offerIds: [ 'multi-year-55' ] } ] : [] ),
		],
	};
}
