import { queryClient } from '@automattic/api-queries';
import pagejs from '@automattic/calypso-router';
import { WIDE_BREAKPOINT } from '@automattic/viewport';
import { useBreakpoint } from '@automattic/viewport-react';
import { QueryClientProvider } from '@tanstack/react-query';
import { translate } from 'i18n-calypso';
import React, { useMemo, Suspense } from 'react';
import DocumentHead from 'calypso/components/data/document-head';
import { useCurrentRoute } from 'calypso/components/route';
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
import { getSelectedSite } from 'calypso/state/ui/selectors';
import SitesDashboardHeader from './sites-dashboard-header';
import DefaultSitesDataViews from './sites-dataviews/default-sites';
import type { SitePreviewPane } from './types';

// todo: we are using A4A styles until we extract them as common styles in the ItemsDashboard component
import './style.scss';

// Add Dotcom specific styles
import './dotcom-style.scss';

interface SitesDashboardProps {
	selectedSiteFeaturePreview?: React.ReactNode;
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

const SitesDashboard = ( { selectedSiteFeaturePreview = undefined }: SitesDashboardProps ) => {
	const isWide = useBreakpoint( WIDE_BREAKPOINT );
	const selectedSite = useSelector( getSelectedSite );

	const sitePreviewPane: SitePreviewPane = useMemo(
		() => ( {
			getUrl: ( site ) => `/sites/${ site.slug }`,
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
			className="sites-dashboard sites-dashboard__layout domains-overview"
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

			<LayoutColumn className="site-preview-pane domains-overview__details" wide>
				{ selectedSiteFeaturePreview }
			</LayoutColumn>
		</Layout>
	);
};

export default SitesDashboard;
