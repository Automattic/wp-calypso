import page from '@automattic/calypso-router';
import { addQueryArgs, removeQueryArgs } from '@wordpress/url';
import i18n from 'i18n-calypso';
import { dashboardLink } from 'calypso/dashboard/utils/link';
import { bumpStat } from 'calypso/lib/analytics/mc';
import { successNotice } from 'calypso/state/notices/actions';
import { getSelectedSite } from 'calypso/state/ui/selectors';
import SitesDashboard from './components/sites-dashboard';
import { areHostingFeaturesSupported } from './hosting/features';
import type { Context, Context as PageJSContext } from '@automattic/calypso-router';

/**
 * Renders the site list next to the domain management pages under `/overview/site-domain/*`.
 */
export function siteDashboard( context: Context, next: () => void ) {
	context.primary = <SitesDashboard selectedSiteFeaturePreview={ context.primary } />;
	next();
}

/**
 * The site list lives in the Dashboard; `/sites` and `/p2s` only remain as redirects
 * so that old links keep working.
 */
export function redirectToDashboardSiteList( context: PageJSContext ) {
	const path = context.pathname.startsWith( '/p2s' )
		? '/sites'
		: removeQueryArgs( context.canonicalPath, 'origin_admin_bar' );

	bumpStat( 'dashboard-redirect', 'site-list' );
	window.location.replace( dashboardLink( path ) );
}

/**
 * The site overview lives in the Dashboard; `/sites/:site` and `/overview/:site` only remain
 * as redirects so that old links keep working.
 */
export function redirectToDashboardSiteOverview( context: PageJSContext ) {
	const query = context.querystring ? `?${ context.querystring }` : '';

	bumpStat( 'dashboard-redirect', 'site-overview' );
	window.location.replace( dashboardLink( `/sites/${ context.params.site }${ query }` ) );
}

/**
 * The site settings live in the Dashboard; `/sites/:site/settings/*` and the older
 * `/sites/settings/*` URLs only remain as redirects so that old links keep working.
 */
export function redirectToDashboardSiteSettings( feature?: string ) {
	return ( context: PageJSContext ) => {
		const subpage = feature ?? context.params.feature;
		const path = `/sites/${ context.params.site }/settings${ subpage ? `/${ subpage }` : '' }`;
		const query = context.querystring ? `?${ context.querystring }` : '';

		bumpStat( 'dashboard-redirect', 'site-settings' );
		window.location.replace( dashboardLink( `${ path }${ query }` ) );
	};
}

/**
 * The site's hosting screens (monitoring, logs, deployments, performance and staging site)
 * live in the Dashboard; their classic URLs only remain as redirects so that old links keep working.
 */
export function redirectToDashboardSitePage(
	stat: string,
	getPath: ( params: Record< string, string > ) => string
) {
	return ( context: PageJSContext ) => {
		const query = context.querystring ? `?${ context.querystring }` : '';

		bumpStat( 'dashboard-redirect', stat );
		window.location.replace( dashboardLink( `${ getPath( context.params ) }${ query }` ) );
	};
}

export function redirectToHostingFeaturesIfNotAtomic( context: PageJSContext, next: () => void ) {
	const state = context.store.getState();
	const site = getSelectedSite( state );

	if ( ! areHostingFeaturesSupported( site ) ) {
		return page.redirect( addQueryArgs( `/hosting-features/${ site?.slug }`, context.query ) );
	}

	next();
}

export function showHostingFeaturesNoticeIfPresent( context: PageJSContext, next: () => void ) {
	// Update the url and show the notice after a redirect
	if ( context.query && context.query.hosting_features === 'activated' ) {
		context.store.dispatch(
			successNotice( i18n.translate( 'Hosting features activated successfully!' ), {
				displayOnNextPage: true,
			} )
		);
		// Remove query param without triggering a re-render
		window.history.replaceState(
			null,
			'',
			removeQueryArgs( window.location.href, 'hosting_features' )
		);
	}

	next();
}
