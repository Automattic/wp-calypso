import { sitesQuery } from '@automattic/api-queries';
import { useQuery } from '@tanstack/react-query';
import { Button } from '@wordpress/components';
import { useDispatch } from '@wordpress/data';
import { __ } from '@wordpress/i18n';
import { store as noticesStore } from '@wordpress/notices';
import { useCallback, useState } from 'react';
import { AgencyNotices } from '../../../agency/components/agency-notices';
import MigrationsCommissionsContent from '../../../agency/migration-commissions/components/commissions-content';
import useCanTagSitesForCommission from '../../../agency/migration-commissions/hooks/use-can-tag-sites-for-commission';
import useFetchTaggedSitesForMigration from '../../../agency/migration-commissions/hooks/use-fetch-tagged-sites-for-migration';
import MissingPaymentSettingsNotice, {
	useMissingPaymentSettings,
} from '../../../agency/payouts/components/missing-payment-settings-notice';
import { useAnalytics } from '../../../app/analytics';
import { useLocale } from '../../../app/locale';
import { DataViewsCard } from '../../../components/dataviews-card';
import { PageHeader } from '../../../components/page-header';
import PageLayout from '../../../components/page-layout';

export default function MigrationsScreen() {
	const locale = useLocale();
	const { recordTracksEvent } = useAnalytics();
	const { createSuccessNotice, createErrorNotice } = useDispatch( noticesStore );
	const { canTagSitesForCommission, migrationTags } = useCanTagSitesForCommission();
	const { data: sites = [] } = useQuery( sitesQuery() );
	const { data, isLoading } = useFetchTaggedSitesForMigration();
	const taggedSites = data ?? [];
	const missingPaymentSettings = useMissingPaymentSettings( {
		hasCommissionActivity: taggedSites.length > 0,
		isLoadingActivity: isLoading,
	} );

	const [ isAddSitesModalOpen, setIsAddSitesModalOpen ] = useState( false );

	const getSiteCreatedAt = useCallback(
		( blogId: number ) => sites.find( ( site ) => site?.ID === blogId )?.options?.created_at,
		[ sites ]
	);

	const onSuccess = useCallback(
		( message: string, options?: { id?: string; duration?: number } ) =>
			createSuccessNotice( message, { type: 'snackbar', id: options?.id } ),
		[ createSuccessNotice ]
	);

	const onError = useCallback(
		( message: string ) => createErrorNotice( message, { type: 'snackbar' } ),
		[ createErrorNotice ]
	);

	const onOpenAddSitesModal = useCallback( () => {
		recordTracksEvent( 'calypso_a4a_migrations_commissions_tag_sites_click' );
		setIsAddSitesModalOpen( true );
	}, [ recordTracksEvent ] );

	return (
		<PageLayout
			header={
				<PageHeader
					title={ __( 'Migrations' ) }
					description={ __( 'Earn commissions for migrating sites to Automattic hosting.' ) }
					actions={
						canTagSitesForCommission ? (
							<Button variant="primary" __next40pxDefaultSize onClick={ onOpenAddSitesModal }>
								{ __( 'Tag sites for commission' ) }
							</Button>
						) : undefined
					}
				/>
			}
			notices={
				<AgencyNotices
					candidates={ [
						{
							id: 'missing-payment-settings',
							...missingPaymentSettings,
							notice: (
								<MissingPaymentSettingsNotice
									hasCommissionActivity={ taggedSites.length > 0 }
									commissionType="migrations"
								/>
							),
						},
					] }
				/>
			}
		>
			<MigrationsCommissionsContent
				taggedSites={ taggedSites }
				isLoading={ isLoading }
				recordTracksEvent={ recordTracksEvent }
				onSuccess={ onSuccess }
				onError={ onError }
				getSiteCreatedAt={ getSiteCreatedAt }
				locale={ locale }
				canTagSitesForCommission={ canTagSitesForCommission }
				migrationTags={ migrationTags }
				isAddSitesModalOpen={ isAddSitesModalOpen }
				onCloseAddSitesModal={ () => setIsAddSitesModalOpen( false ) }
				onOpenAddSitesModal={ onOpenAddSitesModal }
				TableWrapper={ DataViewsCard }
			/>
		</PageLayout>
	);
}
