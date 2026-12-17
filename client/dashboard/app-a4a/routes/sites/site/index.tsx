import { activeAgencyQuery, siteBySlugQuery } from '@automattic/api-queries';
import { useSuspenseQuery } from '@tanstack/react-query';
import { useViewportMatch } from '@wordpress/compose';
import ActivityCard from '../../../../agency/sites/components/site-activity-card';
import BackupCard from '../../../../agency/sites/components/site-backup-card';
import AgencySiteHeaderActions from '../../../../agency/sites/components/site-header-actions';
import NoAccessCallout from '../../../../agency/sites/components/site-no-access-callout';
import AgencySitePlanCard from '../../../../agency/sites/components/site-plan-card';
import ScanCard from '../../../../agency/sites/components/site-scan-card';
import { getSiteName } from '../../../../agency/sites/dataviews/site-data';
import { isTeamMemberWithoutSiteAccess } from '../../../../agency/sites/utils/access';
import Grid from '../../../../components/grid';
import { PageHeader } from '../../../../components/page-header';
import PageLayout from '../../../../components/page-layout';
import SiteOverviewFields from '../../../../sites/components/site-overview-fields';
import PerformanceCard from '../../../../sites/performance/components/performance-card';
import { siteTypeSupportsFeature } from '../../../../sites/utils/type-feature-support';
import VisibilityCard from '../../../../sites/visibility/components/visibility-card';
import { agencySiteRoute } from './route';

// Mirrors the WordPress.com site overview: the tall plan card sits beside
// columns of two shorter cards, so it doesn't stretch its row neighbor.
function getGridLayout( {
	isLargeViewport,
	isSmallViewport,
}: {
	isLargeViewport: boolean;
	isSmallViewport: boolean;
} ) {
	if ( isLargeViewport ) {
		return { columns: 3, rows: 1 };
	}
	if ( isSmallViewport ) {
		return { columns: 1, rows: 3 };
	}
	return { columns: 2, rows: 2 };
}

export default function AgencySiteOverviewScreen() {
	const { siteSlug } = agencySiteRoute.useParams();
	const site = agencySiteRoute.useLoaderData();
	const { data: fullSite } = useSuspenseQuery( siteBySlugQuery( siteSlug ) );
	const { data: agency } = useSuspenseQuery( activeAgencyQuery() );
	const isSmallViewport = useViewportMatch( 'medium', '<' );
	const isLargeViewport = useViewportMatch( 'xlarge' );
	const gap = isSmallViewport ? 'lg' : 'xl';
	const gridLayout = getGridLayout( { isLargeViewport, isSmallViewport } );

	if ( isTeamMemberWithoutSiteAccess( fullSite, agency ) ) {
		return (
			<PageLayout header={ <PageHeader title={ getSiteName( site ) } /> }>
				<NoAccessCallout />
			</PageLayout>
		);
	}

	return (
		<PageLayout
			header={
				<PageHeader
					title={ getSiteName( site ) }
					description={ <SiteOverviewFields site={ fullSite } /> }
					actions={ <AgencySiteHeaderActions site={ site } fullSite={ fullSite } /> }
				/>
			}
		>
			<Grid { ...gridLayout } gap={ gap }>
				<AgencySitePlanCard agencySite={ site } site={ fullSite } />
				<Grid columns={ 1 } rows={ 2 } gap={ gap }>
					<VisibilityCard site={ fullSite } />
					<BackupCard site={ site } />
				</Grid>
				<Grid columns={ 1 } rows={ 2 } gap={ gap }>
					{ siteTypeSupportsFeature( fullSite, 'performance' ) && (
						<PerformanceCard site={ fullSite } />
					) }
					<ScanCard site={ site } siteSlug={ siteSlug } />
				</Grid>
			</Grid>
			<ActivityCard />
		</PageLayout>
	);
}
