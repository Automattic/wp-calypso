import { activeAgencyQuery } from '@automattic/api-queries';
import { useQuery } from '@tanstack/react-query';
import { useRouter } from '@tanstack/react-router';
import { Button } from '@wordpress/components';
import { __ } from '@wordpress/i18n';
import { Stack } from '@wordpress/ui';
import { lazy, Suspense, useCallback, useMemo, useState } from 'react';
import { useIsApprovalGated } from '../../../agency/approval/components/approval-gate';
import { AgencyNotices } from '../../../agency/components/agency-notices';
import MissingPaymentSettingsNotice, {
	useMissingPaymentSettings,
} from '../../../agency/payouts/components/missing-payment-settings-notice';
import AddWooPaymentsToSite from '../../../agency/woopayments/components/add-woopayments-to-site';
import CommissionsTable from '../../../agency/woopayments/components/commissions-table';
import ConsolidatedViews from '../../../agency/woopayments/components/consolidated-views';
import { useDownloadCommissionsReport } from '../../../agency/woopayments/hooks/use-download-commissions-report';
import useWooPaymentsDashboardData from '../../../agency/woopayments/hooks/use-woopayments-dashboard-data';
import { useAnalytics } from '../../../app/analytics';
import { useConsumeSearchParams } from '../../../app/hooks/use-consume-search-params';
import { useLocale } from '../../../app/locale';
import { DataViewsCard } from '../../../components/dataviews-card';
import EmptyState from '../../../components/empty-state';
import { PageHeader } from '../../../components/page-header';
import PageLayout from '../../../components/page-layout';
import { wooPaymentsSetupRoute } from './setup/site/route';

import './style.scss';

// Agencies with sites only need the landing content once they open “Learn more”.
const WooPaymentsLanding = lazy(
	() =>
		import(
			/* webpackChunkName: "async-load-a4a-woopayments-landing" */ '../../../agency/woopayments/components/woopayments-landing'
		)
);
const WooPaymentsLearnMoreModal = lazy(
	() =>
		import(
			/* webpackChunkName: "async-load-a4a-woopayments-learn-more-modal" */ '../../../agency/woopayments/components/woopayments-landing/learn-more-modal'
		)
);

export default function WooPaymentsScreen() {
	const { data: agency } = useQuery( activeAgencyQuery() );
	const agencyId = agency?.id ?? 0;

	const {
		isLoading,
		showEmptyState,
		hasSites,
		woopaymentsData,
		isLoadingWooPaymentsData,
		sitesWithPluginsStates,
	} = useWooPaymentsDashboardData( agencyId );
	const missingPaymentSettings = useMissingPaymentSettings( {
		hasCommissionActivity: hasSites,
		isLoadingActivity: isLoading,
	} );
	const { recordTracksEvent } = useAnalytics();
	const locale = useLocale();
	const { downloadCommissionsReport } = useDownloadCommissionsReport( agencyId );
	const router = useRouter();
	const isApprovalGated = useIsApprovalGated();
	const [ isLearnMoreOpen, setIsLearnMoreOpen ] = useState( false );
	const [ isAddSiteRequested, setIsAddSiteRequested ] = useState( false );
	useConsumeSearchParams( [ 'add-woopayments-to-site' ], {
		when: ( params ) => params[ 'add-woopayments-to-site' ] === 'true',
		onConsume: () => setIsAddSiteRequested( true ),
	} );
	const handleAddSiteAutoOpen = useCallback( () => setIsAddSiteRequested( false ), [] );

	const navigateToSiteSetup = useCallback(
		( siteId: number ) =>
			router.navigate( {
				to: wooPaymentsSetupRoute.fullPath,
				params: { siteId: String( siteId ) },
			} ),
		[ router ]
	);

	const excludedSiteIds = useMemo(
		() => sitesWithPluginsStates.map( ( site ) => site.blogId ),
		[ sitesWithPluginsStates ]
	);

	const addWooPaymentsToSite = (
		<AddWooPaymentsToSite
			agencyId={ agencyId }
			excludedSiteIds={ excludedSiteIds }
			recordTracksEvent={ recordTracksEvent }
			onSelectSite={ navigateToSiteSetup }
			shouldUseRouterLink
			isApprovalGated={ isApprovalGated }
			autoOpen={ isAddSiteRequested }
			onAutoOpen={ handleAddSiteAutoOpen }
		/>
	);

	const header = (
		<PageHeader
			title={ __( 'WooPayments commissions' ) }
			description={ __( 'Earn revenue share from WooPayments on your clients’ stores.' ) }
			actions={
				hasSites ? (
					<Stack gap="sm" align="center" justify="flex-start" wrap="wrap">
						<Button
							__next40pxDefaultSize
							variant="tertiary"
							className="dashboard-woopayments-learn-more-button"
							onClick={ () => {
								recordTracksEvent( 'calypso_a4a_woopayments_learn_more_click' );
								setIsLearnMoreOpen( true );
							} }
						>
							{ __( 'Learn more' ) }
						</Button>
						{ addWooPaymentsToSite }
					</Stack>
				) : undefined
			}
		/>
	);

	if ( isLoading ) {
		return <PageLayout header={ header } />;
	}

	return (
		<PageLayout
			header={ header }
			notices={
				<AgencyNotices
					candidates={ [
						{
							id: 'missing-payment-settings',
							...missingPaymentSettings,
							notice: (
								<MissingPaymentSettingsNotice
									hasCommissionActivity={ hasSites }
									commissionType="woopayments"
								/>
							),
						},
					] }
				/>
			}
		>
			{ showEmptyState ? (
				<div className="dashboard-woopayments-landing-view">
					<EmptyState.Wrapper>
						<Suspense fallback={ null }>
							<WooPaymentsLanding cta={ addWooPaymentsToSite } />
						</Suspense>
					</EmptyState.Wrapper>
				</div>
			) : (
				<Stack direction="column" gap="xl">
					<ConsolidatedViews
						woopaymentsData={ woopaymentsData }
						isLoading={ isLoadingWooPaymentsData }
						locale={ locale }
					/>
					<DataViewsCard>
						<CommissionsTable
							sites={ sitesWithPluginsStates }
							woopaymentsData={ woopaymentsData }
							isLoadingWooPaymentsData={ isLoadingWooPaymentsData }
							recordTracksEvent={ recordTracksEvent }
							onDownloadReport={ downloadCommissionsReport }
							onContinueSetup={ navigateToSiteSetup }
						/>
					</DataViewsCard>
				</Stack>
			) }
			{ isLearnMoreOpen && (
				<Suspense fallback={ null }>
					<WooPaymentsLearnMoreModal onClose={ () => setIsLearnMoreOpen( false ) } />
				</Suspense>
			) }
		</PageLayout>
	);
}
