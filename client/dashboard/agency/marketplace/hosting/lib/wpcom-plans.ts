import { __ } from '@wordpress/i18n';
import {
	WPCOM_BUSINESS_PLAN_SLUG,
	WPCOM_PERSONAL_PLAN_SLUG,
	WPCOM_PREMIUM_PLAN_SLUG,
} from '../../lib/wpcom-hosting';
import type { AgencyProduct } from '@automattic/api-core';

export interface WpcomPlanCopy {
	/** The plan's short name on its tile, e.g. "Business". */
	label: string;
	/** Who the plan is for, under the tile's price. */
	description?: string;
	/** The "What's included with each site" list; empty for a plan without copy. */
	features: string[];
}

const getBusinessFeatures = () => [
	__( '50GB of storage' ),
	__( 'Free staging site' ),
	__( 'Unrestricted bandwidth' ),
	__( 'Global CDN with 28+ locations' ),
	__( 'Real-time backups' ),
	__( '24/7 expert support' ),
];

// TODO: Draft copy from the design mockups, pending the final marketing copy.
export function getWpcomPlanCopy( plan: AgencyProduct ): WpcomPlanCopy {
	switch ( plan.slug ) {
		case WPCOM_PERSONAL_PLAN_SLUG:
			return {
				label: __( 'Personal' ),
				description: __( 'Simple sites like portfolios and local businesses.' ),
				features: [
					__( '6GB of storage' ),
					__( 'Free domain for one year' ),
					__( 'No ads for visitors' ),
					__( 'All premium themes' ),
					__( 'Extend with WordPress plugins' ),
					__( 'AI website builder' ),
				],
			};
		case WPCOM_PREMIUM_PLAN_SLUG:
			return {
				label: __( 'Premium' ),
				description: __( 'Adds stats, SEO tools and payments.' ),
				features: [
					__( '13GB of storage' ),
					__( 'Free domain for one year' ),
					__( 'Premium stats' ),
					__( 'Advanced SEO tools' ),
					__( 'PayPal and Stripe payments' ),
					__( 'Priority support' ),
				],
			};
		case WPCOM_BUSINESS_PLAN_SLUG:
			return {
				label: __( 'Business' ),
				description: __( 'Staging, backups and SSH, with volume pricing.' ),
				features: getBusinessFeatures(),
			};
		default:
			return { label: plan.name, features: [] };
	}
}
