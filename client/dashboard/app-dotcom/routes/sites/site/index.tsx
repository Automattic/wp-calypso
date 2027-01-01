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
import { addQueryArgs } from '@wordpress/url';
import clsx from 'clsx';
import { useRef, useState } from 'react';
import { useAnalytics } from '../../../../app/analytics';
import { useAppContext } from '../../../../app/context';
import { PerformanceTrackerStop } from '../../../../app/performance-tracking';
import Divider from '../../../../components/divider';
import FlashMessage from '../../../../components/flash-message';
import Grid, { type GapSize } from '../../../../components/grid';
import { GuidedTourContextProvider, GuidedTourStep } from '../../../../components/guided-tour';
import OverviewCard from '../../../../components/overview-card';
import { PageHeader } from '../../../../components/page-header';
import PageLayout from '../../../../components/page-layout';
import UpsellCTAButton from '../../../../components/upsell-cta-button';
import DomainsCard from '../../../../domains/domain-list/components/domains-card';
import { useSiteIsPreview } from '../../../../hooks/use-site-is-preview';
import LatestActivityCard from '../../../../sites/activity/components/latest-activity-card';
import BackupCard from '../../../../sites/backups/components/backup-card';
import AgencySiteShareCard from '../../../../sites/components/agency-site-share-card';
import { EmailBlockNotice, getEmailBlock } from '../../../../sites/components/email-block-notice';
import { InaccessibleJetpackNotice } from '../../../../sites/components/inaccessible-jetpack-notice';
import { SitesNoticeArbiter } from '../../../../sites/components/notice-arbiter';
import PausedPreviewOverview from '../../../../sites/components/paused-preview-overview';
import PreviewSiteOverview from '../../../../sites/components/preview-site-overview';
import SiteActionMenu from '../../../../sites/components/site-action-menu';
import SiteOverviewFields from '../../../../sites/components/site-overview-fields';
import SubscribersCard from '../../../../sites/components/subscribers-card';
import TwoStepRequiredNotice, {
	useSiteRequiresTwoStep,
} from '../../../../sites/components/two-step-required-notice';
import DIFMOfferCard from '../../../../sites/difm/components/difm-offer-card';
import DifmOfferDeepLink from '../../../../sites/difm/components/difm-offer-card/deep-link';
import DifmOfferThankYou from '../../../../sites/difm/components/difm-offer-card/thank-you';
import { FreePlanTrialOfferNotice } from '../../../../sites/free-plan-trial/components/free-plan-trial-offer-notice';
import { useShouldShowFreePlanTrialOffer } from '../../../../sites/free-plan-trial/hooks/use-should-show-free-plan-trial-offer';
import HostingActivationDeepLink from '../../../../sites/hosting-features/components/hosting-activation-deep-link';
import MigrateSiteCard from '../../../../sites/migration/components/migrate-site-card';
import {
	MigrationCompletedNotice,
	useShouldShowMigrationCompletedNotice,
} from '../../../../sites/migration/components/migration-completed-notice';
import {
	SiteDownNotice,
	useSiteDownSince,
} from '../../../../sites/monitoring/components/site-down-notice';
import PerformanceCard from '../../../../sites/performance/components/performance-card';
import PlanCard from '../../../../sites/plan/components/plan-card';
import ScanCard from '../../../../sites/scan/components/scan-card';
import {
	SiteCopyCompletedNotice,
	useShouldShowSiteCopyCompletedNotice,
} from '../../../../sites/site-copy/components/site-copy-completed-notice';
import PlanOfferCard from '../../../../sites/site-overview-upsells/components/plan-offer-card';
import { useSiteOverviewUpsells } from '../../../../sites/site-overview-upsells/hooks/use-site-overview-upsells';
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
import { getSiteDisplayName } from '../../../../utils/site-name';
import { getSitePlanDisplayName } from '../../../../utils/site-plan';
import { isSelfHostedJetpackConnected } from '../../../../utils/site-types';
import { getSitePlanUpgradeUrl } from '../../../../utils/site-url';
import type { MigrationCompletedSearch } from '../../../../sites/migration/components/migration-completed-notice';
import type { SiteOverviewUpsell } from '../../../../sites/site-overview-upsells/hooks/use-site-overview-upsells';
import type { StaticSiteImportSearch } from '../../../../sites/static-site-import/types';
import type { Site } from '@automattic/api-core';
import './style.scss';

export type SiteOverviewPreviewSearch = { preview?: 'paused' | 'active' };

export type SiteOverviewSearch = StaticSiteImportSearch &
	MigrationCompletedSearch &
	SiteOverviewPreviewSearch;

const DAY_IN_MS = 24 * 60 * 60 * 1000;
const PROTOTYPE_PREVIEW_DAYS = 30;

/** Prototype: the preview state of a site, which `?preview=` can fake on any site. */
function usePrototypePreview( site: Site, state: SiteOverviewPreviewSearch[ 'preview' ] ) {
	const preview = useSiteIsPreview( site );
	const [ now ] = useState( () => Date.now() );

	if ( ! state ) {
		return { ...preview, isPaused: false };
	}

	return {
		...preview,
		isLoading: false,
		isPreview: true,
		expiresAt: preview.expiresAt ?? new Date( now + PROTOTYPE_PREVIEW_DAYS * DAY_IN_MS ),
		isPaused: state === 'paused',
	};
}

const HEADER_UPGRADE_UPSELL_ID = 'site-overview-header-upgrade';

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

function SiteOverviewPrimaryCards( {
	site,
	gap,
	planOffer,
}: {
	site: Site;
	gap: GapSize;
	planOffer: SiteOverviewUpsell< 'planOffer' >;
} ) {
	const renderPlanCard = () => {
		// Hold back only this card, so the rest of the page doesn't wait for the experiment.
		if ( planOffer.isLoading ) {
			return (
				<OverviewCard
					title={ __( 'Plan' ) }
					icon={ wordpress }
					heading={ getSitePlanDisplayName( site ) }
					isLoading
				/>
			);
		}
		if ( planOffer.variation === 'plan_offer' ) {
			return <PlanOfferCard site={ site } variation={ planOffer.variation } />;
		}
		return <PlanCard site={ site } />;
	};

	return (
		<>
			{ renderPlanCard() }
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

export default function SiteOverviewScreen( {
	siteSlug,
	search = {},
}: {
	siteSlug: string;
	search?: SiteOverviewSearch;
} ) {
	const { data: site } = useSuspenseQuery( siteBySlugQuery( siteSlug ) );
	const { supports } = useAppContext();
	const isLargeViewport = useViewportMatch( 'wide' );
	const isSmallViewport = useViewportMatch( 'medium', '<' );
	const isSingleColumnGrid = useViewportMatch( 'large', '<' );
	const spacing = isSmallViewport ? SPACING.SMALL : SPACING.DEFAULT;
	const gap = isSmallViewport ? 'lg' : 'xl';
	const gridLayout = getGridLayout( {
		count: 3,
		isLargeViewport,
		isSmallViewport: isSmallViewport || isSingleColumnGrid,
	} );

	const { recordTracksEvent } = useAnalytics();
	const wpAdminButtonRef = useRef( null );

	const stagingSiteSyncForNotice = useStagingSiteSyncForNotice( site );
	const isStorageWarningVisible = useShouldShowStorageWarningBanner( site );
	const isMigrationCompletedNoticeVisible = useShouldShowMigrationCompletedNotice( site );
	const siteDownSince = useSiteDownSince( site );
	const siteRequiresTwoStep = useSiteRequiresTwoStep( site );
	const showTwoStepRequiredNotice = supports.me && siteRequiresTwoStep;
	const siteImport = useStaticSiteImport( site.ID, search.importSessionId, {
		launch: search.launch,
	} );
	const isOpeningPreview = useOpenPreviewWhenReady( siteImport );
	const preview = usePrototypePreview( site, search.preview );
	const showImportProgress = siteImport?.status === 'moving' || isOpeningPreview;
	const migrationCompletedNotice = isMigrationCompletedNoticeVisible && ! showImportProgress && (
		<MigrationCompletedNotice key={ site.ID } site={ site } />
	);
	// Arriving from a finished migration's own page, show its notice even when the arbiter picks another.
	const isArrivingFromMigration =
		search.migration === 'completed' || siteImport?.status === 'finished';
	const isSiteCopyCompletedNoticeVisible = useShouldShowSiteCopyCompletedNotice( site );
	const showFreePlanTrialOffer = useShouldShowFreePlanTrialOffer( site );
	const { planOffer, upgradeButton } = useSiteOverviewUpsells( site );

	const renderActions = () => {
		if ( ! site.options?.admin_url ) {
			return null;
		}

		return (
			<>
				<StagingSiteSyncDropdown siteSlug={ siteSlug } />
				{ upgradeButton.variation === 'upgrade_button' && (
					<UpsellCTAButton
						__next40pxDefaultSize
						size="default"
						variant="secondary"
						href={ addQueryArgs( getSitePlanUpgradeUrl( site ), {
							ref: HEADER_UPGRADE_UPSELL_ID,
						} ) }
						upsellId={ HEADER_UPGRADE_UPSELL_ID }
						upsellFeatureId="plan"
						tracksProperties={ { variation: upgradeButton.variation } }
						text={ __( 'Upgrade' ) }
					/>
				) }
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
					description={ ! preview.isPaused && <SiteOverviewFields site={ site } /> }
					actions={ ! preview.isPaused && renderActions() }
				/>
			}
			notices={
				<>
					{ stagingSiteSyncForNotice && (
						<StagingSiteSyncNotice site={ site } syncState={ stagingSiteSyncForNotice } />
					) }
					{ siteImport && <StaticSiteImportNotice siteImport={ siteImport } /> }
					{ showImportFailed && <StaticSiteImportFailed site={ site } /> }
					{ isArrivingFromMigration && migrationCompletedNotice }
					<SitesNoticeArbiter>
						{ site.__inaccessible_jetpack_error && (
							<InaccessibleJetpackNotice
								error={ site.__inaccessible_jetpack_error }
								site={ site }
							/>
						) }
						{ siteDownSince && <SiteDownNotice site={ site } downSince={ siteDownSince } /> }
						{ showTwoStepRequiredNotice && <TwoStepRequiredNotice site={ site } /> }
						{ !! getEmailBlock( site ) && <EmailBlockNotice site={ site } /> }
						{ isStorageWarningVisible && <StorageWarningBanner site={ site } /> }
						{ ! isArrivingFromMigration && migrationCompletedNotice }
						{ isSiteCopyCompletedNoticeVisible && (
							<SiteCopyCompletedNotice key={ site.ID } site={ site } />
						) }
						{ showFreePlanTrialOffer && (
							<FreePlanTrialOfferNotice site={ site } surface="overview" />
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
			{ preview.isPaused && <PausedPreviewOverview site={ site } /> }
			{ ! showImportProgress && ! showImportFailed && preview.expiresAt && ! preview.isPaused && (
				<PreviewSiteOverview
					site={ site }
					expiresAt={ preview.expiresAt }
					shareUrl={ preview.shareUrl }
				/>
			) }
			{ ! showImportProgress &&
				! showImportFailed &&
				! preview.isLoading &&
				! preview.isPreview && (
					<VStack alignment="stretch" spacing={ isSmallViewport ? 5 : 10 }>
						<Grid { ...gridLayout } gap={ gap }>
							<SiteOverviewPrimaryCards site={ site } gap={ gap } planOffer={ planOffer } />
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
