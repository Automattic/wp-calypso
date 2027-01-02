import { HostingFeatures } from '@automattic/api-core';
import { addQueryArgs } from '@wordpress/url';
import { getCurrentDashboard } from '../../app/routing';
import { dashboardLink, wpcomLink } from '../../utils/link';
import type { Site } from '@automattic/api-core';

/**
 * Links to the plans that include hosting features. After the purchase, the site opens with the
 * activation modal, which returns to `redirectTo` once the transfer is done.
 */
export function getHostingUpgradeUrl( site: Site, redirectTo?: string ) {
	return addQueryArgs( wpcomLink( '/setup/plan-upgrade' ), {
		siteSlug: site.slug,
		// Only plans that include hosting features, not just Business.
		feature: HostingFeatures.SFTP,
		dashboard: getCurrentDashboard(),
		cancel_to: dashboardLink( `/sites/${ site.slug }` ),
		redirect_to: addQueryArgs( dashboardLink( `/sites/${ site.slug }?activate-hosting=true` ), {
			...( redirectTo && { redirect_to: redirectTo } ),
		} ),
	} );
}
