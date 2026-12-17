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
	description: string;
	/** The "What's included" list. */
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

// TODO: Placeholder copy for Personal and Premium until the final marketing copy lands.
export function getWpcomPlanCopy( plan: AgencyProduct ): WpcomPlanCopy {
	switch ( plan.slug ) {
		case WPCOM_PERSONAL_PLAN_SLUG:
			return {
				label: __( 'Personal' ),
				description: __( 'Essential hosting for simple sites and blogs.' ),
				features: [
					__( '6GB of storage' ),
					__( 'Unrestricted bandwidth' ),
					__( 'Global CDN with 28+ locations' ),
					__( 'Ad-free experience' ),
					__( 'Daily backups' ),
					__( 'Email support' ),
				],
			};
		case WPCOM_PREMIUM_PLAN_SLUG:
			return {
				label: __( 'Premium' ),
				description: __( 'More storage and design tools for growing sites.' ),
				features: [
					__( '13GB of storage' ),
					__( 'Unrestricted bandwidth' ),
					__( 'Global CDN with 28+ locations' ),
					__( 'Premium themes' ),
					__( 'Advanced design tools' ),
					__( 'Live chat support' ),
				],
			};
		case WPCOM_BUSINESS_PLAN_SLUG:
			return {
				label: __( 'Business' ),
				description: __( 'Plugins, themes and developer tools for client sites.' ),
				features: getBusinessFeatures(),
			};
		default:
			return { label: plan.name, description: '', features: getBusinessFeatures() };
	}
}
