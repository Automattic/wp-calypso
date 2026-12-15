import { queryClient } from '@automattic/api-queries';
import pagejs from '@automattic/calypso-router';
import { WIDE_BREAKPOINT } from '@automattic/viewport';
import { useBreakpoint } from '@automattic/viewport-react';
import { QueryClientProvider } from '@tanstack/react-query';
import clsx from 'clsx';
import { translate } from 'i18n-calypso';
import React, { useMemo, useRef, Suspense } from 'react';
import DocumentHead from 'calypso/components/data/document-head';
import GuidedTour from 'calypso/components/guided-tour';
import { GuidedTourContextProvider } from 'calypso/components/guided-tour/data/guided-tour-context';
import { useCurrentRoute } from 'calypso/components/route';
import { useSiteExcerptsQuery } from 'calypso/data/sites/use-site-excerpts-query';
import Layout from 'calypso/layout/hosting-dashboard';
import LayoutColumn from 'calypso/layout/hosting-dashboard/column';
import LayoutHeader, {
	LayoutHeaderActions as Actions,
	LayoutHeaderTitle as Title,
} from 'calypso/layout/hosting-dashboard/header';
import LayoutTop from 'calypso/layout/hosting-dashboard/top';
import { recordTracksEvent } from 'calypso/lib/analytics/tracks';
import { useSelector } from 'calypso/state';
import { shouldShowSiteDashboard } from 'calypso/state/global-sidebar/selectors';
import { getSite } from 'calypso/state/sites/selectors';
import { getSelectedSite } from 'calypso/state/ui/selectors';
import {
	CALYPSO_ONBOARDING_TOURS_PREFERENCE_NAME,
	CALYPSO_ONBOARDING_TOURS_EVENT_NAMES,
	useOnboardingTours,
} from '../onboarding-tours';
import { OVERVIEW, FEATURE_TO_ROUTE_MAP } from './site-preview-pane/constants';
import DotcomPreviewPane from './site-preview-pane/dotcom-preview-pane';
import SitesDashboardHeader from './sites-dashboard-header';
import DefaultSitesDataViews from './sites-dataviews/default-sites';
import type { SitePreviewPane } from './types';

// todo: we are using A4A styles until we extract them as common styles in the ItemsDashboard component
import './style.scss';

// Add Dotcom specific styles
import './dotcom-style.scss';

import './guided-tours.scss';

interface SitesDashboardProps {
	initialSiteFeature?: string;
	selectedSiteFeaturePreview?: React.ReactNode;
	sectionName?: string;
	isOnlyLayoutView?: boolean;
}

export function showSitesPage( route: string, openInNewTab = false ) {
	const currentParams = new URL( window.location.href ).searchParams;
	const newUrl = new URL( route, window.location.origin );

	const supportedParams = [ 'page', 'per-page', 'search', 'status' ];
	supportedParams.forEach( ( param ) => {
		if ( currentParams.has( param ) ) {
			const value = currentParams.get( param );
			if ( value ) {
				newUrl.searchParams.set( param, value );
			}
		}
	} );

	if ( openInNewTab ) {
		const newWindow = window.open(
			newUrl.toString().replace( window.location.origin, '' ),
			'_blank'
		);
		if ( newWindow ) {
			newWindow.opener = null;
		}
	} else {
		pagejs.show( newUrl.toString().replace( window.location.origin, '' ) );
	}
}

const SitesDashboard = ( {
	initialSiteFeature = OVERVIEW,
	selectedSiteFeaturePreview = undefined,
	isOnlyLayoutView = undefined,
}: SitesDashboardProps ) => {
	const isWide = useBreakpoint( WIDE_BREAKPOINT );
	const selectedSite = useSelector( getSelectedSite );
	const getSiteFromState = useSelector(
		( state ) => ( siteId: number ) => getSite( state, siteId )
	);
	const { data: allSites = [] } = useSiteExcerptsQuery(
		[],
		undefined,
		'all',
		[ 'is_a4a_dev_site', 'site_migration' ],
		[ 'theme_slug' ],
		// Don't fetch sites on narrow screens since the list is not visible.
		isWide
	);

	const onboardingTours = useOnboardingTours();

	const closeSitePreviewPane = () => showSitesPage( '/sites' );

	const initialSiteFeatureRef = useRef( initialSiteFeature );
	initialSiteFeatureRef.current = initialSiteFeature;

	const sitePreviewPane: SitePreviewPane = useMemo(
		() => ( {
			getUrl: ( site ) => {
				return `/${ FEATURE_TO_ROUTE_MAP[ initialSiteFeatureRef.current ].replace(
					':site',
					site.slug
				) }`;
			},
			open: ( site, source, openInNewTab ) => {
				recordTracksEvent( 'calypso_sites_dashboard_open_site_preview_pane', {
					site_id: site.ID,
					source,
					is_staging_site: site.is_wpcom_staging_site ?? null,
				} );
				showSitesPage( sitePreviewPane.getUrl( site ), openInNewTab );
			},
		} ),
		[]
	);

	const changeSitePreviewPane = ( siteId: number ) => {
		// allSites does not always query all sites (e.g. for small screens),
		// so we need to get the site from the state in those cases
		const targetSite =
			allSites.find( ( site ) => site.ID === siteId ) || getSiteFromState( siteId );
		if ( targetSite ) {
			sitePreviewPane.open( targetSite, 'environment_switcher' );
		}
	};

	const { currentSection, currentRoute } = useCurrentRoute() as {
		currentSection: false | { group?: string; name?: string };
		currentRoute: string;
	};
	const showSiteDashboard = useSelector( ( state ) =>
		shouldShowSiteDashboard( {
			state,
			siteId: selectedSite?.ID ?? null,
			section: currentSection as { group?: string },
			route: currentRoute,
		} )
	);
	if ( ! selectedSite || ! showSiteDashboard ) {
		return null;
	}

	const listTitle = translate( 'Sites' );

	return (
		<Layout
			className={ clsx(
				'sites-dashboard',
				'sites-dashboard__layout',
				isOnlyLayoutView && 'domains-overview'
			) }
			wide
			title={ null }
		>
			<DocumentHead title={ listTitle } />

			{ isWide && (
				<LayoutColumn className="sites-overview" wide>
					<LayoutTop withNavigation={ false }>
						<LayoutHeader>
							<Title>{ listTitle }</Title>
							<Actions>
								<SitesDashboardHeader />
							</Actions>
						</LayoutHeader>
					</LayoutTop>

					<Suspense fallback={ null }>
						<QueryClientProvider client={ queryClient }>
							<DefaultSitesDataViews
								selectedSiteId={ selectedSite.ID }
								sitePreviewPane={ sitePreviewPane }
							/>
						</QueryClientProvider>
					</Suspense>
				</LayoutColumn>
			) }

			<GuidedTourContextProvider
				guidedTours={ onboardingTours }
				preferenceNames={ CALYPSO_ONBOARDING_TOURS_PREFERENCE_NAME }
				eventNames={ CALYPSO_ONBOARDING_TOURS_EVENT_NAMES }
			>
				<LayoutColumn
					className={ clsx( 'site-preview-pane', isOnlyLayoutView && 'domains-overview__details' ) }
					wide
				>
					{ isOnlyLayoutView ? (
						selectedSiteFeaturePreview
					) : (
						<DotcomPreviewPane
							site={ selectedSite }
							selectedSiteFeature={ initialSiteFeature }
							selectedSiteFeaturePreview={ selectedSiteFeaturePreview }
							closeSitePreviewPane={ closeSitePreviewPane }
							changeSitePreviewPane={ changeSitePreviewPane }
						/>
					) }
				</LayoutColumn>
				<GuidedTour defaultTourId="siteManagementTour" />
			</GuidedTourContextProvider>
		</Layout>
	);
};

export default SitesDashboard;
