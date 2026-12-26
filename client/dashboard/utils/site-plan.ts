import { DotcomPlans, JetpackPlans, JetpackFeatures, WooHostedPlans } from '@automattic/api-core';
import { __ } from '@wordpress/i18n';
import {
	chartBar,
	cloud,
	megaphone,
	next,
	removeBug,
	search,
	shield,
	video,
} from '@wordpress/icons';
import { hasPlanFeature } from '../utils/site-features';
import type { JetpackFeatureSlug, Site, StorePlanSlug } from '@automattic/api-core';

export const JETPACK_PRODUCTS = [
	{
		id: JetpackFeatures.STATS,
		icon: chartBar,
		label: __( 'Jetpack Stats' ),
		description: __( 'Clear, concise, and actionable analysis of your site performance.' ),
	},
	{
		id: JetpackFeatures.BACKUPS,
		icon: cloud,
		label: __( 'Jetpack VaultPress Backup' ),
		description: __(
			'Real-time backups save every change, and one-click restores get you back online quickly.'
		),
	},
	{
		id: JetpackFeatures.SOCIAL_ENHANCED_PUBLISHING,
		icon: megaphone,
		label: __( 'Jetpack Social' ),
		description: __(
			'Auto‑share your posts to social networks and track engagement in one place.'
		),
	},
	{
		id: JetpackFeatures.CLOUD_CRITICAL_CSS,
		icon: next,
		label: __( 'Jetpack Boost' ),
		description: __( 'Improves your site speed and performance.' ),
	},
	{
		id: JetpackFeatures.ANTISPAM,
		icon: removeBug,
		label: __( 'Akismet Anti-spam' ),
		description: __( 'Automatically clear spam from comments and forms.' ),
	},
	{
		id: JetpackFeatures.SEARCH,
		icon: search,
		label: __( 'Jetpack Search' ),
		description: __( 'Instantly deliver the most relevant results to your visitors.' ),
	},
	{
		id: JetpackFeatures.SCAN,
		icon: shield,
		label: __( 'Jetpack Scan' ),
		description: __( 'Guard against malware and bad actors 24/7.' ),
	},
	{
		id: JetpackFeatures.VIDEOPRESS,
		icon: video,
		label: __( 'Jetpack VideoPress' ),
		description: __( 'Powerful and flexible video hosting.' ),
	},
];

export function getJetpackProductsForSite( site: Pick< Site, 'plan' > ) {
	return JETPACK_PRODUCTS.filter( ( product ) =>
		hasPlanFeature( site, product.id as JetpackFeatureSlug )
	);
}

export function getSitePlanDisplayName( site: Site ) {
	if ( site.is_wpcom_staging_site ) {
		return __( 'Staging Site' );
	}

	const plan = site.plan;
	if ( ! plan ) {
		return '';
	}

	if ( plan.product_slug === JetpackPlans.PLAN_JETPACK_FREE ) {
		const products = getJetpackProductsForSite( site );
		if ( products.length === 1 ) {
			return products[ 0 ].label;
		}
		if ( products.length > 1 ) {
			return __( 'Jetpack' );
		}
		return __( 'Jetpack Free' );
	}

	// Display the short name for WP.com plans.
	// Determine if the plan is a WP.com plan by checking if the license key is empty.
	if ( ! plan.license_key ) {
		return plan.product_name_short;
	}

	return plan.product_name || plan.product_name_short;
}

export const isSitePlanNotOneOf = ( site: Site, plans: StorePlanSlug[] ) => {
	if ( ! site.plan ) {
		return false;
	}

	return ! ( plans as string[] ).includes( site.plan.product_slug );
};

export const isSitePlanBigSkyTrial = ( site: Site ) => {
	if ( ! site.plan ) {
		return false;
	}

	const { launch_status, options, plan } = site;
	if ( options?.site_creation_flow !== 'ai-site-builder' || launch_status !== 'unlaunched' ) {
		return false;
	}

	const { product_slug } = plan;
	if ( ! product_slug ) {
		return true;
	}

	// The same plans as Calypso's `isSiteBigSkyTrial`: a site on any of them has nothing left to buy.
	return isSitePlanNotOneOf( site, [
		DotcomPlans.PERSONAL,
		DotcomPlans.PERSONAL_MONTHLY,
		DotcomPlans.PERSONAL_2_YEARS,
		DotcomPlans.PERSONAL_3_YEARS,
		DotcomPlans.BUSINESS,
		DotcomPlans.BUSINESS_MONTHLY,
		DotcomPlans.BUSINESS_2_YEARS,
		DotcomPlans.BUSINESS_3_YEARS,
		DotcomPlans.ECOMMERCE,
		DotcomPlans.ECOMMERCE_MONTHLY,
		DotcomPlans.ECOMMERCE_2_YEARS,
		DotcomPlans.ECOMMERCE_3_YEARS,
		DotcomPlans.PREMIUM,
		DotcomPlans.PREMIUM_MONTHLY,
		DotcomPlans.PREMIUM_2_YEARS,
		DotcomPlans.PREMIUM_3_YEARS,
	] );
};

export const isSitePlanPaid = ( site: Site ) => {
	return isSitePlanNotOneOf( site, [
		JetpackPlans.PLAN_JETPACK_FREE,
		DotcomPlans.FREE_PLAN,
		WooHostedPlans.WOO_HOSTED_FREE_PLAN,
	] );
};

export const isSitePlanLaunchable = ( site: Site ) => {
	return isSitePlanNotOneOf( site, [
		DotcomPlans.ECOMMERCE_TRIAL_MONTHLY,
		DotcomPlans.MIGRATION_TRIAL_MONTHLY,
	] );
};

export function isSitePlanTrial( site: Pick< Site, 'plan' > ) {
	const trialPlans = [
		DotcomPlans.ECOMMERCE_TRIAL_MONTHLY,
		DotcomPlans.HOSTING_TRIAL_MONTHLY,
		DotcomPlans.MIGRATION_TRIAL_MONTHLY,
		WooHostedPlans.WOO_HOSTED_FREE_TRIAL_PLAN_MONTHLY,
	] as StorePlanSlug[];

	return trialPlans.includes( site.plan?.product_slug as StorePlanSlug );
}

export function isSitePlanWooHosted( site: Pick< Site, 'plan' > ) {
	const wooHostedPlans = Object.values( WooHostedPlans ) as StorePlanSlug[];
	return wooHostedPlans.includes( site.plan?.product_slug as StorePlanSlug );
}

export function wasBusinessTrial( site: Site ) {
	return site.was_migration_trial || site.was_hosting_trial;
}

export function wasEcommerceTrial( site: Site ) {
	return site.was_ecommerce_trial === true;
}

export function hasSiteTrialEnded( site: Site ) {
	return (
		( wasBusinessTrial( site ) || wasEcommerceTrial( site ) ) &&
		! site.was_upgraded_from_trial &&
		// The trial plan may have expired but can remain the current plan of the site for a short period before it's replaced by the free plan.
		( site.plan?.expired || site.plan?.is_free )
	);
}
