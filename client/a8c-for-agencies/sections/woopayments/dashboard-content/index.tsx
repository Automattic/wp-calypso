import page from '@automattic/calypso-router';
import { useLocale } from '@automattic/i18n-utils';
import { __experimentalVStack as VStack } from '@wordpress/components';
import { addQueryArgs } from '@wordpress/url';
import { useCallback } from 'react';
import { A4A_WOOPAYMENTS_SITE_SETUP_LINK } from 'calypso/a8c-for-agencies/components/sidebar-menu/lib/constants';
import CommissionsTable from 'calypso/dashboard/agency/woopayments/components/commissions-table';
import ConsolidatedViews from 'calypso/dashboard/agency/woopayments/components/consolidated-views';
import { useDownloadCommissionsReport } from 'calypso/dashboard/agency/woopayments/hooks/use-download-commissions-report';
import { useDispatch } from 'calypso/state';
import { recordTracksEvent } from 'calypso/state/analytics/actions';
import type { WooPaymentsData } from '@automattic/api-core';
import type { SitesWithWooPaymentsState } from 'calypso/dashboard/agency/woopayments/types';

import './style.scss';

interface WooPaymentsDashboardContentProps {
	agencyId: number;
	woopaymentsData?: WooPaymentsData;
	isLoadingWooPaymentsData: boolean;
	sitesWithPluginsStates: SitesWithWooPaymentsState[];
}

const WooPaymentsDashboardContent = ( {
	agencyId,
	woopaymentsData,
	isLoadingWooPaymentsData,
	sitesWithPluginsStates,
}: WooPaymentsDashboardContentProps ) => {
	const dispatch = useDispatch();
	const locale = useLocale();
	const { downloadCommissionsReport } = useDownloadCommissionsReport( agencyId );

	const recordTracks = useCallback(
		( eventName: string, properties?: Record< string, unknown > ) => {
			dispatch( recordTracksEvent( eventName, properties ) );
		},
		[ dispatch ]
	);

	const navigateToSiteSetup = useCallback( ( siteId: number ) => {
		page.redirect( addQueryArgs( A4A_WOOPAYMENTS_SITE_SETUP_LINK, { site_id: siteId } ) );
	}, [] );

	return (
		<VStack spacing={ 6 }>
			<ConsolidatedViews
				woopaymentsData={ woopaymentsData }
				isLoading={ isLoadingWooPaymentsData }
				locale={ locale }
			/>
			<div className="redesigned-a8c-table full-width">
				<CommissionsTable
					sites={ sitesWithPluginsStates }
					woopaymentsData={ woopaymentsData }
					isLoadingWooPaymentsData={ isLoadingWooPaymentsData }
					recordTracksEvent={ recordTracks }
					onDownloadReport={ downloadCommissionsReport }
					onContinueSetup={ navigateToSiteSetup }
				/>
			</div>
		</VStack>
	);
};

export default WooPaymentsDashboardContent;
