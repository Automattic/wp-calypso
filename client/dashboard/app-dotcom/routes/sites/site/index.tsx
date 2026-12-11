import { siteBySlugQuery, useStaticSiteImport } from '@automattic/api-queries';
import { useSuspenseQuery } from '@tanstack/react-query';
import {
	__experimentalHStack as HStack,
	__experimentalVStack as VStack,
	Button,
} from '@wordpress/components';
import { useViewportMatch } from '@wordpress/compose';
import { __ } from '@wordpress/i18n';
import { wordpress } from '@wordpress/icons';
import clsx from 'clsx';
import { useRef } from 'react';
import { useAnalytics } from '../../../../app/analytics';
import { useAppContext } from '../../../../app/context';
import { PerformanceTrackerStop } from '../../../../app/performance-tracking';
import Divider from '../../../../components/divider';
import FlashMessage from '../../../../components/flash-message';
import Grid, { type GapSize } from '../../../../components/grid';
import { GuidedTourContextProvider, GuidedTourStep } from '../../../../components/guided-tour';
import { PageHeader } from '../../../../components/page-header';
import PageLayout from '../../../../components/page-layout';
import DomainsCard from '../../../../domains/domain-list/components/domains-card';
import { FrustrationEntry } from '../../../../frustration-led/components/frustration-entry';
import { useIsFrustrationLed } from '../../../../frustration-led/store';
import { getDeveloperTools } from '../../../../frustration-led/tools';
import { isFrustrationPrototypeEnabled } from '../../../../frustration-led/utils';
import LatestActivityCard from '../../../../sites/activity/components/latest-activity-card';
import BackupCard from '../../../../sites/backups/components/backup-card';
import AgencySiteShareCard from '../../../../sites/components/agency-site-share-card';
import { EmailBlockNotice, getEmailBlock } from '../../../../sites/components/email-block-notice';
import { InaccessibleJetpackNotice } from '../../../../sites/components/inaccessible-jetpack-notice';
import { SitesNoticeArbiter } from '../../../../sites/components/notice-arbiter';
import SiteActionMenu from '../../../../sites/components/site-action-menu';
import SiteOverviewFields from '../../../../sites/components/site-overview-fields';
import SubscribersCard from '../../../../sites/components/subscribers-card';
import TwoStepRequiredNotice, {
	useSiteRequiresTwoStep,
} from '../../../../sites/components/two-step-required-notice';
import DIFMOfferCard from '../../../../sites/difm/components/difm-offer-card';
import DifmOfferDeepLink from '../../../../sites/difm/components/difm-offer-card/deep-link';
import DifmOfferThankYou from '../../../../sites/difm/components/difm-offer-card/thank-you';
import HostingActivationDeepLink from '../../../../sites/hosting-features/components/hosting-activation-deep-link';
import MigrateSiteCard from '../../../../sites/migration/components/migrate-site-card';
import {
	MigrationCompletedNotice,
	useShouldShowMigrationCompletedNotice,
} from '../../../../sites/migration/components/migration-completed-notice';
import PerformanceCard from '../../../../sites/performance/components/performance-card';
import PlanCard from '../../../../sites/plan/components/plan-card';
import ScanCard from '../../../../sites/scan/components/scan-card';
import {
	SiteCopyCompletedNotice,
	useShouldShowSiteCopyCompletedNotice,
} from '../../../../sites/site-copy/components/site-copy-completed-notice';
import StagingSiteSyncDropdown from '../../../../sites/staging-site/components/staging-site-sync-dropdown';
import { StagingSiteSyncNotice } from '../../../../sites/staging-site/components/staging-site-sync-notice';
import { useStagingSiteSyncForNotice } from '../../../../sites/staging-site/hooks/use-staging-site-sync-for-notice';
import { StaticSiteImportFailed } from '../../../../sites/static-site-import/components/static-site-import-failed';
import { StaticSiteImportNotice } from '../../../../sites/static-site-import/components/static-site-import-notice';
import { StaticSiteImportProgress } from '../../../../sites/static-site-import/components/static-site-import-progress';
import { useOpenPreviewWhenReady } from '../../../../sites/static-site-import/hooks/use-open-preview-when-ready';
import {
	StorageWarningBanner,
	useShouldShowStorageWarningBanner,
} from '../../../../sites/storage/components/storage-warning-banner';
import VisibilityCard from '../../../../sites/visibility/components/visibility-card';
import { hasHostingFeature } from '../../../../utils/site-features';
import { getSiteDisplayName } from '../../../../utils/site-name';
import { isSelfHostedJetpackConnected } from '../../../../utils/site-types';
import type { MigrationCompletedSearch } from '../../../../sites/migration/components/migration-completed-notice';
import type { StaticSiteImportSearch } from '../../../../sites/static-site-import/types';
import type { Site } from '@automattic/api-core';
import '../../../../frustration-led/overview-top.scss';
import './style.scss';

export type SiteOverviewSearch = StaticSiteImportSearch & MigrationCompletedSearch;

type WPBreakpoint = Parameters< typeof useViewportMatch >[ 0 ];

const SPACING = {
	DEFAULT: 6,
	SMALL: 4,
};

function getGridLayout( {
	count,
	isLargeViewport,
	isSmallViewport,
}: {
	count: number;
	isLargeViewport: boolean;
	isSmallViewport: boolean;
} ) {
	if ( isLargeViewport ) {
		return {
			columns: count,
			rows: 1,
		};
	}

	if ( isSmallViewport ) {
		return {
			columns: 1,
			rows: count,
		};
	}

	return {
		columns: 2,
		rows: Math.ceil( count / 2 ),
	};
}

function SiteOverviewPrimaryCards( { site, gap }: { site: Site; gap: GapSize } ) {
	return (
		<>
			<PlanCard site={ site } />
			<Grid columns={ 1 } rows={ 2 } gap={ gap }>
				<VisibilityCard site={ site } />
				<BackupCard site={ site } />
			</Grid>
			<Grid columns={ 1 } rows={ 2 } gap={ gap }>
				{ ( () => {
					if ( site.is_a4a_dev_site ) {
						return <AgencySiteShareCard site={ site } />;
					}
					if ( isSelfHostedJetpackConnected( site ) ) {
						return <SubscribersCard site={ site } />;
					}
					if ( site.plan?.is_free && ! site.is_wpcom_staging_site ) {
						return <MigrateSiteCard site={ site } />;
					}
					return <PerformanceCard site={ site } />;
				} )() }
				<ScanCard site={ site } />
			</Grid>
		</>
	);
}

function SiteOverviewSecondaryCards( {
	site,
	spacing,
	isLargeViewport,
	isSmallViewport,
}: {
	site: Site;
	spacing: number;
	isLargeViewport: boolean;
	isSmallViewport: boolean;
} ) {
	const isSelfHostedJetpackConnectedSite = isSelfHostedJetpackConnected( site );

	return (
		<>
			<HStack
				className={ clsx( 'site-overview-cards', 'site-overview-cards--secondary', {
					'is-large': isLargeViewport,
				} ) }
				spacing={ spacing }
				alignment="flex-start"
			>
				{ ! site.__inaccessible_jetpack_error && (
					<LatestActivityCard site={ site } isCompact={ isSmallViewport } />
				) }
				<VStack spacing={ spacing } justify="start">
					{ ! isSelfHostedJetpackConnectedSite && ! site.is_wpcom_staging_site && (
						<>
							<DIFMOfferCard site={ site } />
							<DomainsCard site={ site } />
						</>
					) }
				</VStack>
			</HStack>
			{ /* Divider re-ordered by CSS to appear above the HStack */ }
			<Divider
				className="site-overview-divider"
				style={ { color: 'var(--dashboard-overview__divider-color)' } }
			/>
		</>
	);
}

function SiteOverview( {
	siteSlug,
	search = {},
	breakpoints,
}: {
	siteSlug: string;
	search?: SiteOverviewSearch;
	breakpoints?: { large: WPBreakpoint; small: WPBreakpoint };
} ) {
	const { data: site } = useSuspenseQuery( siteBySlugQuery( siteSlug ) );
	const { supports } = useAppContext();
	const isLargeViewport = useViewportMatch( breakpoints?.large ?? 'wide' );
	const isSmallViewport = useViewportMatch( breakpoints?.small ?? 'medium', '<' );
	const isSingleColumnGrid = useViewportMatch( 'large', '<' );
	const spacing = isSmallViewport ? SPACING.SMALL : SPACING.DEFAULT;
	const gap = isSmallViewport ? 'lg' : 'xl';
	const gridLayout = getGridLayout( {
		count: 3,
		isLargeViewport,
		isSmallViewport: isSmallViewport || isSingleColumnGrid,
	} );

	// Frustration-led prototype: a free site gets two real cards and one locked-tools panel.
	const isFrustrationLed = useIsFrustrationLed() && isFrustrationPrototypeEnabled();
	const isCompressed =
		isFrustrationLed &&
		getDeveloperTools().some( ( tool ) => ! hasHostingFeature( site, tool.feature ) ) &&
		! site.is_wpcom_staging_site &&
		! isSelfHostedJetpackConnected( site ) &&
		! site.is_a4a_dev_site;

	const { recordTracksEvent } = useAnalytics();
	const wpAdminButtonRef = useRef( null );

	const stagingSiteSyncForNotice = useStagingSiteSyncForNotice( site );
	const isStorageWarningVisible = useShouldShowStorageWarningBanner( site );
	const isMigrationCompletedNoticeVisible = useShouldShowMigrationCompletedNotice( site );
	const siteRequiresTwoStep = useSiteRequiresTwoStep( site );
	const showTwoStepRequiredNotice = supports.me && siteRequiresTwoStep;
	const siteImport = useStaticSiteImport( site.ID, search.importSessionId, {
		launch: search.launch,
	} );
	const isOpeningPreview = useOpenPreviewWhenReady( siteImport );
	const showImportProgress = siteImport?.status === 'moving' || isOpeningPreview;
	const migrationCompletedNotice = isMigrationCompletedNoticeVisible && (
		<MigrationCompletedNotice key={ site.ID } site={ site } />
	);
	const isSiteCopyCompletedNoticeVisible = useShouldShowSiteCopyCompletedNotice( site );

	const renderActions = () => {
		if ( ! site.options?.admin_url ) {
			return null;
		}

		return (
			<>
				<StagingSiteSyncDropdown siteSlug={ siteSlug } />
				<Button
					ref={ wpAdminButtonRef }
					__next40pxDefaultSize
					variant="primary"
					href={ site.options.admin_url }
					icon={ wordpress }
					onClick={ () =>
						recordTracksEvent( 'calypso_dashboard_site_overview_wp_admin_clicked', {
							site_id: site.ID,
						} )
					}
				>
					{ __( 'WP Admin' ) }
				</Button>
				<PageHeader.ActionMenu>
					<SiteActionMenu site={ site } />
				</PageHeader.ActionMenu>
			</>
		);
	};

	// A refused site keeps its notice: our team can't move content that isn't allowed.
	const showImportFailed = siteImport?.status === 'failed' && ! siteImport.isRefused;

	return (
		<PageLayout
			header={
				<PageHeader
					title={ getSiteDisplayName( site ) }
					description={ <SiteOverviewFields site={ site } /> }
					actions={ renderActions() }
				/>
			}
			notices={
				<>
					{ stagingSiteSyncForNotice && (
						<StagingSiteSyncNotice site={ site } syncState={ stagingSiteSyncForNotice } />
					) }
					{ siteImport && ! showImportProgress && ! showImportFailed && (
						<StaticSiteImportNotice site={ site } siteImport={ siteImport } />
					) }
					{ showImportFailed && <StaticSiteImportFailed site={ site } /> }
					{ /* With the query string, show the notice even when the arbiter picks another. */ }
					{ search.migration === 'completed' && migrationCompletedNotice }
					<SitesNoticeArbiter>
						{ site.__inaccessible_jetpack_error && (
							<InaccessibleJetpackNotice
								error={ site.__inaccessible_jetpack_error }
								site={ site }
							/>
						) }
						{ showTwoStepRequiredNotice && <TwoStepRequiredNotice site={ site } /> }
						{ !! getEmailBlock( site ) && <EmailBlockNotice site={ site } /> }
						{ isStorageWarningVisible && ! isCompressed && <StorageWarningBanner site={ site } /> }
						{ search.migration !== 'completed' && migrationCompletedNotice }
						{ isSiteCopyCompletedNoticeVisible && (
							<SiteCopyCompletedNotice key={ site.ID } site={ site } />
						) }
					</SitesNoticeArbiter>
				</>
			}
		>
			{ siteImport && showImportProgress && (
				<StaticSiteImportProgress
					siteImport={ siteImport }
					isPreview={ Boolean( site.plan?.is_free ) }
				/>
			) }
			{ ! showImportProgress && ! showImportFailed && isCompressed && (
				<VStack alignment="stretch" spacing={ isSmallViewport ? 5 : 8 }>
					{ /* Plan and visibility on the left, kept small; the latest activity top right. */ }
					<Grid
						className="frustration-overview-top"
						columns={ isSmallViewport ? 1 : 2 }
						gap={ gap }
						align="stretch"
					>
						<VStack alignment="stretch" spacing={ 4 }>
							<PlanCard site={ site } isCompact />
							<VisibilityCard site={ site } />
						</VStack>
						{ ! site.__inaccessible_jetpack_error && (
							<LatestActivityCard site={ site } isCompact={ isSmallViewport } limit={ 3 } />
						) }
					</Grid>
					{ /* The locked-feature upsells, as the problems they solve. */ }
					<FrustrationEntry site={ site } />
				</VStack>
			) }
			{ ! showImportProgress && ! showImportFailed && ! isCompressed && (
				<VStack alignment="stretch" spacing={ isSmallViewport ? 5 : 10 }>
					<Grid { ...gridLayout } gap={ gap }>
						<SiteOverviewPrimaryCards site={ site } gap={ gap } />
					</Grid>
					<SiteOverviewSecondaryCards
						site={ site }
						spacing={ spacing }
						isLargeViewport={ isLargeViewport }
						isSmallViewport={ isSmallViewport }
					/>
				</VStack>
			) }
			<GuidedTourContextProvider
				tourId="hosting-dashboard-tours-site-overview"
				guidedTours={ [
					{
						id: 'hosting-dashboard-tours-site-overview-wp-admin',
						title: __( 'Go to WP Admin' ),
						description: __(
							'Use this button to quickly switch from the Hosting Dashboard to your WP Admin.'
						),
					},
				] }
			>
				{ wpAdminButtonRef.current && (
					<GuidedTourStep
						id="hosting-dashboard-tours-site-overview-wp-admin"
						target={ wpAdminButtonRef.current }
						placement="bottom"
						inline
					/>
				) }
			</GuidedTourContextProvider>
			<FlashMessage id="migration-cancelled" message={ __( 'Migration cancelled.' ) } />
			<DifmOfferThankYou />
			<DifmOfferDeepLink site={ site } />
			<HostingActivationDeepLink site={ site } />
			<PerformanceTrackerStop />
		</PageLayout>
	);
}

export default SiteOverview;
