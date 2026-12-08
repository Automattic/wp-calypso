import { isSelfHostedJetpackConnected, isSimple } from '../../utils/site-types';
import type { Site } from '@automattic/api-core';

export type SiteTypeFeatureSupports = {
	deployments: boolean;
	edgeRules: boolean;
	performance: boolean;
	monitoring: boolean;
	logs: boolean;
	backups: boolean;
	scan: boolean;
	domains: boolean;
	emails: boolean;
	settings: boolean;
	settingsGeneral?: boolean;
	settingsGeneralAITools?: boolean;
	settingsGeneralRedirect?: boolean;
	settingsServer?: boolean;
	settingsSecurity?: boolean;
	settingsGeneralDotcomSiteVisibility?: boolean;
};

/**
 * Features that can be gated based on site type.
 * This determines route availability, not feature availability within routes.
 */
export type SiteTypeFeature = keyof SiteTypeFeatureSupports;

/**
 * Returns a complete map of which features are supported for a given site type.
 *
 * This is about structural site type (Jetpack-connected, multisite, etc.),
 * NOT about plan features. Plan-based feature checks (hasHostingFeature) should
 * be used within routes to gate content, show upsells, etc.
 */
export function getSiteTypeFeatureSupports( site: Site ): SiteTypeFeatureSupports {
	if ( isSelfHostedJetpackConnected( site ) ) {
		return {
			deployments: false,
			edgeRules: false,
			performance: false,
			monitoring: false,
			logs: false,
			backups: false,
			scan: false,
			domains: false,
			emails: false,
			settings: false,
		};
	}

	if ( site.is_multisite && ! isSimple( site ) ) {
		return {
			deployments: true,
			edgeRules: true,
			performance: true,
			monitoring: true,
			logs: true,
			backups: false,
			scan: false,
			domains: true,
			emails: true,
			settings: true,
			settingsGeneral: true,
			settingsGeneralAITools: true,
			settingsGeneralRedirect: true,
			settingsGeneralDotcomSiteVisibility: true,
			settingsServer: true,
			settingsSecurity: true,
		};
	}

	return {
		deployments: true,
		edgeRules: true,
		performance: true,
		monitoring: true,
		logs: true,
		backups: true,
		scan: true,
		domains: true,
		emails: true,
		settings: true,
		settingsGeneral: true,
		settingsGeneralAITools: true,
		settingsGeneralRedirect: true,
		settingsGeneralDotcomSiteVisibility: true,
		settingsServer: true,
		settingsSecurity: true,
	};
}

/**
 * Determines if a site type supports a specific feature.
 */
export function siteTypeSupportsFeature( site: Site, feature: SiteTypeFeature ): boolean {
	return !! getSiteTypeFeatureSupports( site )[ feature ];
}
