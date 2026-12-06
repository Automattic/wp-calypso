import { DotcomFeatures, type Site } from '@automattic/api-core';
import { siteBySlugQuery } from '@automattic/api-queries';
import { useQuery } from '@tanstack/react-query';
import { useRouterState } from '@tanstack/react-router';
import { useAnalytics } from '../../app/analytics';
import { useAuth } from '../../app/auth';
import { useHelpCenter } from '../../app/help-center';
import { useLocale } from '../../app/locale';
import { useHostingFeatureActivation } from '../../sites/hosting-features/components/hosting-feature-activation-callout/use-hosting-feature-activation';
import { dashboardLinkWithBackport } from '../../utils/link';
import { getBackupUrl } from '../../utils/site-backup';
import { getSitePlanUpgradeUrl } from '../../utils/site-url';
import { SiteExpiryNoticeBanner } from './banner';
import { getAtomicRevivalStep } from './get-atomic-revival-step';
import { isUrgentState, useSiteExpiryNotice } from './use-site-expiry-notice';
import type { SiteExpiryNoticeBannerProps } from './banner';
import type { ReactNode } from 'react';

/** `siteRoute`'s id in `app/router/sites`; every site page's route id starts with it. */
const SITE_ROUTE_ID = '/sites/$siteSlug';

export interface SiteExpiryNoticeCandidate {
	node: ReactNode;
	/** Outranks the page's own notices: a week or less to go, already lapsed, or a revival step on the overview. */
	isUrgent: boolean;
}

/**
 * The sitewide expiry notice as an arbiter candidate, or null off site pages and
 * when there is nothing to say. Eligibility is settled by
 * `ensureSiteExpiryNoticeData` in the site route's loader, so the answer is
 * known on the page's first render.
 */
export function useSiteExpiryNoticeCandidate(): SiteExpiryNoticeCandidate | null {
	// The leaf match, not the route objects: it is free of the dashboard's
	// basePath, and it keeps this hook off `app/router/sites`, which every
	// site page test mocks and which lazy-loads the pages that mount the arbiter.
	const { routeId, siteSlug } = useRouterState( {
		select: ( routerState ) => {
			const leaf = routerState.matches.at( -1 );
			const params = ( leaf?.params ?? {} ) as { siteSlug?: string };
			return { routeId: leaf?.routeId ?? '', siteSlug: params.siteSlug ?? '' };
		},
	} );
	const page = getPageName( routeId );
	const { data: site } = useQuery( {
		...siteBySlugQuery( siteSlug ),
		enabled: page !== null && siteSlug !== '',
	} );
	const { user } = useAuth();
	const locale = useLocale();
	const { recordTracksEvent } = useAnalytics();
	const isDashboardScreen = page === 'overview';
	const state = useSiteExpiryNotice( site?.ID ?? 0, {
		isDashboardScreen,
		currentUserId: user.ID,
		isAtomic: !! site?.is_wpcom_atomic,
		atomicRevivalStep: getAtomicRevivalStep( site ),
		locale,
	} );

	if ( page === null || ! site || ! state ) {
		return null;
	}

	// The restore is done on the backups pages, so the notice would only get in the way there.
	if ( state.kind === 'revival' && state.step === 'restore-backup' && page === 'backups' ) {
		return null;
	}

	return {
		isUrgent: isUrgentState( state, isDashboardScreen ),
		node: (
			<CandidateBanner
				site={ site }
				state={ state }
				locale={ locale }
				surface="dashboard-site"
				eventProperties={ { page } }
				recordTracksEvent={ recordTracksEvent }
			/>
		),
	};
}

/**
 * Loads the Help Center and hosting activation only when a notice shows. The
 * arbiter runs on every site page, where neither is always available or cheap.
 */
function CandidateBanner( {
	site,
	...props
}: Pick<
	SiteExpiryNoticeBannerProps,
	'state' | 'locale' | 'surface' | 'eventProperties' | 'recordTracksEvent'
> & {
	site: Site;
} ) {
	const overviewUrl = dashboardLinkWithBackport( `/sites/${ site.slug }` );
	const { setShowHelpCenter, setNavigateToRoute } = useHelpCenter();
	const openSupport = ( message: string ) => {
		setNavigateToRoute( `/odie?query=${ encodeURIComponent( message ) }` );
		setShowHelpCenter( true );
	};
	// Don't wait for a feature: not every plan with Atomic has SFTP.
	const { activate, modal } = useHostingFeatureActivation( {
		site,
		tracksFeatureId: 'atomic-revival',
		redirectTo: overviewUrl,
		enabled: props.state.kind === 'revival' && props.state.step === 'activate-hosting',
	} );
	return (
		<>
			<SiteExpiryNoticeBanner
				{ ...props }
				siteId={ site.ID }
				viewOtherPlansUrl={ getSitePlanUpgradeUrl( site ) }
				// Return to the overview, where the next step shows first. Only plans with
				// self-serve backups (Business and higher) can finish the flow by restoring one.
				renewPlanUrl={ getSitePlanUpgradeUrl( site, {
					feature: DotcomFeatures.BACKUPS_SELF_SERVE,
					redirectTo: overviewUrl,
				} ) }
				restoreBackupUrl={ getBackupUrl( site ) }
				onContactSupport={ openSupport }
				onActivateHosting={ activate }
			/>
			{ modal }
		</>
	);
}

/**
 * Which site page an event came from: `overview` for `/sites/{slug}`, and the
 * first segment after the slug anywhere deeper.
 */
function getPageName( routeId: string ): string | null {
	if ( routeId !== SITE_ROUTE_ID && ! routeId.startsWith( SITE_ROUTE_ID + '/' ) ) {
		return null;
	}
	const withinSite = routeId.slice( SITE_ROUTE_ID.length );
	return withinSite.split( '/' ).filter( Boolean )[ 0 ] ?? 'overview';
}
