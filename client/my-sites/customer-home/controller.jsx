import { getAiLaunchpadStatus } from '@automattic/api-core';
import page from '@automattic/calypso-router';
import { captureException } from '@automattic/calypso-sentry';
import { browserLocation } from '@automattic/calypso-url';
import { fetchLaunchpad } from '@automattic/launchpad';
import { BUILD_FLOW, WRITE_FLOW } from '@automattic/onboarding';
import { prefetchHomeLayout } from 'calypso/data/home/use-home-layout-query';
import { getHomeLayoutQueryParams } from 'calypso/data/home/use-home-layout-query-params';
import { areLaunchpadTasksCompleted } from 'calypso/landing/stepper/declarative-flow/internals/steps-repository/launchpad/task-helper';
import { isRemovedFlow } from 'calypso/landing/stepper/utils/flow-redirect-handler';
import { getLoggedInLandingPage, getUnreachableSiteDashboardLink } from 'calypso/lib/landing-page';
import { getQueryArgs } from 'calypso/lib/query-args';
import { getSiteFragment } from 'calypso/lib/route';
import { addQueryArgs } from 'calypso/lib/url';
import { bumpStat } from 'calypso/state/analytics/actions';
import { requestSite } from 'calypso/state/sites/actions';
import isSiteBigSkyTrial from 'calypso/state/sites/plans/selectors/is-site-big-sky-trial';
import {
	canCurrentUserUseCustomerHome,
	getSiteAdminUrl,
	getSiteUrl,
} from 'calypso/state/sites/selectors';
import {
	getSelectedSiteSlug,
	getSelectedSiteId,
	getSelectedSite,
} from 'calypso/state/ui/selectors';
import { redirectToLaunchpad } from 'calypso/utils';
import CustomerHome from './main';

export default function renderHome( context, next ) {
	const state = context.store.getState();
	const site = getSelectedSite( state );

	// Scroll to the top
	if ( typeof window !== 'undefined' ) {
		window.scrollTo( 0, 0 );
	}

	context.primary = <CustomerHome key={ site.ID } site={ site } />;

	next();
}

// Bare /home sends the user where they'd normally land, not to the site picker.
export async function redirectToLandingPage( context, next ) {
	let destination;

	try {
		destination = await getLoggedInLandingPage( context.store );
	} catch ( error ) {
		captureException( error );
	}

	if ( ! destination || destination === context.pathname ) {
		next();
		return;
	}

	if ( context.querystring ) {
		destination += ( destination.includes( '?' ) ? '&' : '?' ) + context.querystring;
	}

	if ( destination.startsWith( '/' ) ) {
		page.redirect( destination );
	} else {
		browserLocation.assign( destination );
	}
}

// The wp-admin dashboard has its own launch celebration, which reads `celebrate-launch`.
function getAdminDashboardUrl( state, siteId, celebrateLaunch ) {
	const url = getSiteAdminUrl( state, siteId, 'index.php' );
	return url && celebrateLaunch === 'true'
		? addQueryArgs( { 'celebrate-launch': 'true' }, url )
		: url;
}

export async function maybeRedirect( context, next ) {
	const siteFragment = context.params.site || getSiteFragment( context.path );
	let fetchedSite;
	try {
		fetchedSite = await context.store.dispatch( requestSite( siteFragment ) );
	} catch ( e ) {
		// If the network returns an error we don't want the page to fail to load
		captureException( e );
	}

	const state = context.store.getState();
	const slug = getSelectedSiteSlug( state );

	if ( ! canCurrentUserUseCustomerHome( state ) ) {
		page.redirect( `/stats/day/${ slug }` );
		return;
	}

	const unreachableSiteLink = getUnreachableSiteDashboardLink( fetchedSite );
	if ( unreachableSiteLink ) {
		browserLocation.replace( unreachableSiteLink );
		return;
	}

	const { verified, courseSlug, from, celebrateLaunch, legacyHome } = getQueryArgs() || {};
	const siteId = getSelectedSiteId( state );

	// Launches celebrate on the wp-admin dashboard. Links from before that, such as an old checkout
	// redirect, still come here and must celebrate there too, whatever the site's setup.
	if ( celebrateLaunch === 'true' ) {
		const redirectUrl = getAdminDashboardUrl( state, siteId, celebrateLaunch );
		if ( redirectUrl ) {
			browserLocation.replace( redirectUrl );
			return;
		}
	}

	// The courseSlug is to display pages with onboarding videos for learning,
	// so we should not redirect the page to launchpad.
	if ( courseSlug ) {
		return next();
	}

	if ( isSiteBigSkyTrial( state, siteId ) ) {
		const siteUrl = getSiteUrl( state, siteId );
		if ( siteUrl !== null ) {
			window.location.replace(
				siteUrl + '/wp-admin/site-editor.php?canvas=edit&ai-website-builder-trial=home'
			);
			return;
		}
	}

	const site = getSelectedSite( state );

	// The AI Launchpad replaces My Home: while it's active, setup happens on its
	// wp-admin page; once completed, the wp-admin dashboard takes over (My Home
	// stays hidden from the sidebar for these sites).
	// `?legacyHome=1` keeps these sites on My Home, for working on what older sites still see.
	const skipWpAdminRedirect = legacyHome === '1';
	const aiLaunchpadStatus = site && getAiLaunchpadStatus( site );
	if ( aiLaunchpadStatus && ! skipWpAdminRedirect ) {
		const redirectUrl =
			aiLaunchpadStatus === 'active'
				? getSiteAdminUrl( state, siteId, 'admin.php?page=site-setup-wp-admin' )
				: getAdminDashboardUrl( state, siteId, celebrateLaunch );
		if ( redirectUrl ) {
			window.location.replace( redirectUrl );
			return;
		}
	}

	// My Home only goes with the legacy launchpad. Everyone else on AI Launchpad and no-guidance
	// sites, including users who can't open Site Setup, lands on the plain wp-admin dashboard.
	if (
		! skipWpAdminRedirect &&
		( site?.options?.wpcom_ai_launchpad_enabled || site?.options?.wpcom_ai_launchpad_no_guidance )
	) {
		const redirectUrl = getAdminDashboardUrl( state, siteId, celebrateLaunch );
		if ( redirectUrl ) {
			browserLocation.replace( redirectUrl );
			return;
		}
	}

	// Started before awaiting anything else so it overlaps the section's chunk load.
	const launchpadPromise = fetchLaunchpad( slug ).catch( () => null );

	// My Home renders a placeholder until the card layout arrives. Asking for it here puts
	// it in flight during the rest of this middleware and the section's chunk load, rather
	// than only once the cards mount. Deliberately not awaited — nothing here needs it.
	prefetchHomeLayout(
		context.queryClient,
		siteId,
		getHomeLayoutQueryParams( context.query )
	).catch( () => {} );

	try {
		const isSiteLaunched = site?.launch_status === 'launched' || false;

		const {
			launchpad_screen: launchpadScreenOption,
			site_intent: siteIntentOption,
			checklist: launchpadChecklist,
		} = ( await launchpadPromise ) ?? {};

		const shouldShowLaunchpad = ! isRemovedFlow( siteIntentOption );

		if (
			shouldShowLaunchpad &&
			launchpadScreenOption === 'full' &&
			! areLaunchpadTasksCompleted( launchpadChecklist, isSiteLaunched )
		) {
			if ( from === 'full-launchpad' ) {
				// A guard to prevent infinite loops (#98122)
				context.store.dispatch(
					bumpStat(
						'calypso_customer_home_launchpad_infinite_loop_guard',
						site?.launch_status ?? 'null'
					)
				);
			} else {
				// The new stepper launchpad onboarding flow isn't registered within the "page"
				// client-side router, so page.redirect won't work. We need to use the
				// traditional window.location Web API.
				// Blog sites' Launchpad lives in the build flow; going there directly skips Stepper's redirect.
				redirectToLaunchpad(
					slug,
					siteIntentOption === WRITE_FLOW ? BUILD_FLOW : siteIntentOption,
					verified
				);
				return;
			}
		}
	} catch ( error ) {}

	next();
}
