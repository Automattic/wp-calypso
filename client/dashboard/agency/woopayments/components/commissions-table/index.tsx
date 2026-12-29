import { isWpError } from '@automattic/api-core';
import { Modal, Spinner } from '@wordpress/components';
import { useDispatch } from '@wordpress/data';
import { DataViews as WPDataViews, filterSortAndPaginate } from '@wordpress/dataviews';
import { __ } from '@wordpress/i18n';
import { download, external } from '@wordpress/icons';
import { store as noticesStore } from '@wordpress/notices';
import { Stack } from '@wordpress/ui';
import { useCallback, useMemo, useState } from 'react';
import { DataViews } from '../../../../components/dataviews';
import { Text } from '../../../../components/text';
import { TextBlur } from '../../../../components/text-blur';
import { getSiteData } from '../../utils/site-data';
import {
	SiteColumn,
	TransactionsColumn,
	CommissionsPaidColumn,
	TimeframeCommissionsColumn,
	WooPaymentsStatusColumn,
	CommissionEligibilityColumn,
} from '../site-columns';
import type { RecordTracksEvent, SitesWithWooPaymentsState } from '../../types';
import type { WooPaymentsData } from '@automattic/api-core';
import type { Field, View } from '@wordpress/dataviews';

interface CommissionsTableProps {
	sites: SitesWithWooPaymentsState[];
	woopaymentsData?: WooPaymentsData;
	isLoadingWooPaymentsData: boolean;
	recordTracksEvent: RecordTracksEvent;
	onDownloadReport: ( siteId: number ) => Promise< void >;
	onContinueSetup: ( siteId: number ) => void;
}

export default function CommissionsTable( {
	sites,
	woopaymentsData,
	isLoadingWooPaymentsData,
	recordTracksEvent,
	onDownloadReport,
	onContinueSetup,
}: CommissionsTableProps ) {
	const [ isGeneratingReport, setIsGeneratingReport ] = useState( false );
	const { createInfoNotice, createErrorNotice } = useDispatch( noticesStore );

	const [ view, setView ] = useState< View >( {
		type: 'table',
		page: 1,
		perPage: 50,
		search: '',
		filters: [],
		sort: { field: '', direction: 'asc' },
		titleField: 'site',
		fields: [
			'transactions',
			'commissionsPaid',
			'timeframeCommissions',
			'woopaymentsStatus',
			'commissionEligibility',
		],
	} );

	const fields = useMemo< Field< SitesWithWooPaymentsState >[] >(
		() => [
			{
				id: 'site',
				label: __( 'Site' ),
				getValue: ( { item } ) => item.siteUrl,
				render: ( { item } ) => <SiteColumn site={ item.siteUrl } />,
				enableGlobalSearch: true,
				enableHiding: false,
				enableSorting: false,
			},
			{
				id: 'transactions',
				label: __( 'Transactions' ),
				getValue: () => '-',
				render: ( { item } ) => (
					<TextBlur isBlurred={ isLoadingWooPaymentsData } length={ 6 }>
						<TransactionsColumn
							transactions={ getSiteData( woopaymentsData, item.blogId ).transactions }
						/>
					</TextBlur>
				),
				enableHiding: false,
				enableSorting: false,
			},
			{
				id: 'commissionsPaid',
				label: __( 'Commissions paid' ),
				getValue: () => '-',
				render: ( { item } ) => (
					<TextBlur isBlurred={ isLoadingWooPaymentsData } length={ 6 }>
						<CommissionsPaidColumn payout={ getSiteData( woopaymentsData, item.blogId ).payout } />
					</TextBlur>
				),
				enableHiding: false,
				enableSorting: false,
			},
			{
				id: 'timeframeCommissions',
				label: __( 'Timeframe commissions' ),
				getValue: () => '-',
				render: ( { item } ) => (
					<TextBlur isBlurred={ isLoadingWooPaymentsData } length={ 6 }>
						<TimeframeCommissionsColumn
							estimatedPayout={ getSiteData( woopaymentsData, item.blogId ).estimatedPayout }
						/>
					</TextBlur>
				),
				enableHiding: false,
				enableSorting: false,
			},
			{
				id: 'woopaymentsStatus',
				label: __( 'WooPayments status' ),
				getValue: () => '-',
				render: ( { item } ) => (
					<WooPaymentsStatusColumn
						state={ item.state }
						siteId={ item.blogId }
						recordTracksEvent={ recordTracksEvent }
						onContinueSetup={ onContinueSetup }
					/>
				),
				enableHiding: false,
				enableSorting: false,
			},
			{
				id: 'commissionEligibility',
				label: __( 'Commission eligibility' ),
				getValue: () => '-',
				render: ( { item } ) => (
					<CommissionEligibilityColumn
						state={ item.state }
						siteId={ item.blogId }
						woopaymentsData={ woopaymentsData }
					/>
				),
				enableHiding: false,
				enableSorting: false,
			},
		],
		[ isLoadingWooPaymentsData, woopaymentsData, recordTracksEvent, onContinueSetup ]
	);

	const { data, paginationInfo } = useMemo(
		() => filterSortAndPaginate( sites, view, fields ),
		[ sites, view, fields ]
	);

	const handleDownloadCommissionsReport = useCallback(
		async ( selectedItems: SitesWithWooPaymentsState[] ) => {
			setIsGeneratingReport( true );
			try {
				await onDownloadReport( selectedItems[ 0 ].blogId );
				recordTracksEvent( 'calypso_a4a_woopayments_download_commissions_report' );
			} catch ( error ) {
				recordTracksEvent( 'calypso_a4a_woopayments_download_commissions_report_error' );
				// The report endpoint answers with this error when the site has no commissions yet.
				if ( isWpError( error ) && ( error.error ?? error.code ) === 'no_commissions' ) {
					createInfoNotice( __( 'This site has no commissions to report yet.' ), {
						type: 'snackbar',
					} );
				} else {
					createErrorNotice( __( 'Failed to download the commissions report.' ), {
						type: 'snackbar',
					} );
				}
			} finally {
				setIsGeneratingReport( false );
			}
		},
		[ onDownloadReport, recordTracksEvent, createInfoNotice, createErrorNotice ]
	);

	const actions = useMemo(
		() => [
			{
				id: 'continue-setup',
				label: __( 'Continue setup' ),
				callback( items: SitesWithWooPaymentsState[] ) {
					recordTracksEvent( 'calypso_a4a_woopayments_setup_in_wp_admin' );
					onContinueSetup( items[ 0 ].blogId );
				},
				isEligible( item: SitesWithWooPaymentsState ) {
					return ! item.state;
				},
			},
			{
				id: 'visit-wp-admin',
				label: __( 'Visit WP Admin' ),
				isPrimary: true,
				icon: external,
				callback( items: SitesWithWooPaymentsState[] ) {
					const isInstalled = items[ 0 ].state === 'active';
					const siteUrl = items[ 0 ].siteUrl;
					const url = isInstalled
						? `${ siteUrl }/wp-admin/admin.php?page=wc-admin&path=/payments/connect`
						: `${ siteUrl }/wp-admin/plugin-install.php?s=woopayments&tab=search&type=term`;
					window.open( url, '_blank' );
					recordTracksEvent( 'calypso_a4a_woopayments_visit_wp_admin' );
				},
				isEligible( item: SitesWithWooPaymentsState ) {
					return item.state !== 'disconnected';
				},
			},
			{
				id: 'download-commissions-report',
				label: __( 'Download commissions report' ),
				icon: download,
				callback: handleDownloadCommissionsReport,
				isEligible( item: SitesWithWooPaymentsState ) {
					return item.state === 'active';
				},
			},
		],
		[ recordTracksEvent, onContinueSetup, handleDownloadCommissionsReport ]
	);

	return (
		<>
			<DataViews< SitesWithWooPaymentsState >
				data={ data }
				getItemId={ ( item ) => `${ item.blogId }` }
				paginationInfo={ paginationInfo }
				fields={ fields }
				searchLabel={ __( 'Search by site' ) }
				actions={ actions }
				view={ view }
				onChangeView={ setView }
				defaultLayouts={ { table: {} } }
			>
				<Stack
					gap="sm"
					align="center"
					justify="space-between"
					className="dataviews__view-actions woopayments-commissions__view-actions"
				>
					<WPDataViews.Search />
					<WPDataViews.ViewConfig />
				</Stack>
				<WPDataViews.Layout />
				<WPDataViews.Footer />
			</DataViews>

			{ isGeneratingReport && (
				<Modal
					title={ __( 'Generating commissions report' ) }
					onRequestClose={ () => setIsGeneratingReport( false ) }
				>
					<Stack gap="md" align="center" justify="flex-start">
						<Spinner />
						<Text>
							{ __( 'Your report is being prepared. The download will begin automatically.' ) }
						</Text>
					</Stack>
				</Modal>
			) }
		</>
	);
}
