import page, { Context as PageJSContext } from '@automattic/calypso-router';
import { browserLocation } from '@automattic/calypso-url';
import { addQueryArgs } from '@wordpress/url';
import {
	makeLayout,
	render as clientRender,
	redirectIfP2,
	redirectIfCurrentUserCannot,
} from 'calypso/controller';
import { dashboardLink } from 'calypso/dashboard/utils/link';
import { bumpStat } from 'calypso/lib/analytics/mc';
import { navigation, siteSelection, sites } from 'calypso/my-sites/controller';
import {
	redirectToDashboardSiteSettings,
	redirectToHostingFeaturesIfNotAtomic,
} from 'calypso/sites/controller';
import { getSelectedSite } from 'calypso/state/ui/selectors';

const redirectForNonSimpleSite = ( context: PageJSContext, next: () => void ) => {
	const state = context.store.getState();
	const site = getSelectedSite( state );
	if ( site && site.jetpack && ! site.plan?.expired ) {
		return page.redirect(
			addQueryArgs( `/sites/${ context.params.site }/settings`, context.query )
		);
	}
	return next();
};

/**
 * Hosting activation lives in the Dashboard's site overview; `/hosting-features/:site`
 * only remains as a redirect so that old links keep working.
 */
const redirectToDashboardHostingActivation = ( context: PageJSContext ) => {
	const { redirect_to: redirectTo } = context.query;

	bumpStat( 'dashboard-redirect', 'hosting-features' );
	browserLocation.replace(
		dashboardLink(
			addQueryArgs( `/sites/${ context.params.site }`, {
				'activate-hosting': true,
				...( typeof redirectTo === 'string' && { redirect_to: redirectTo } ),
			} )
		)
	);
};

export default function () {
	page( '/hosting-config', siteSelection, sites, makeLayout, clientRender );
	page(
		'/hosting-config/:site',
		siteSelection,
		navigation,
		// eslint-disable-next-line @typescript-eslint/ban-ts-comment
		// @ts-ignore
		redirectIfCurrentUserCannot( 'manage_options' ),
		redirectToHostingFeaturesIfNotAtomic,
		redirectToDashboardSiteSettings()
	);

	page( '/hosting-features', siteSelection, sites, makeLayout, clientRender );
	page(
		'/hosting-features/:site',
		siteSelection,
		redirectForNonSimpleSite,
		redirectIfP2,
		redirectToDashboardHostingActivation
	);
}
