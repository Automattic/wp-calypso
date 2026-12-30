import { isWpError } from '@automattic/api-core';
import { formatNumber } from '@automattic/number-formatters';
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
import {
	CommissionsPaidColumn,
	SiteColumn,
	TimeframeCommissionsColumn,
} from '../../../woopayments/components/site-columns';
import { getSiteData } from '../../../woopayments/utils/site-data';
import { PAYMENT_GATEWAYS, PAYMENT_GATEWAY_IDS, getPluginInstallUrl } from '../../utils/gateways';
import { getSiteGateways } from '../../utils/sites';
import { EligibilityColumn, EmptyValue, StatusColumn } from './columns';
import type { EarningsByGateway, GatewaySite, PaymentGatewayId } from '../../types';
import type { Action, Field, View } from '@wordpress/dataviews';

import './style.scss';

// Every column but the site has the same width, and the site takes what is left.
const COLUMN_STYLES = Object.fromEntries(
	[
		'gateway',
		'transactions',
		'commissionsPaid',
		'timeframeCommissions',
		'status',
		'commissionEligibility',
	].map( ( id ) => [ id, { width: '12.5%' } ] )
);

type RecordTracksEvent = ( eventName: string, properties?: Record< string, unknown > ) => void;

interface CommissionsTableProps {
	sites: GatewaySite[];
	earnings: EarningsByGateway;
	isLoadingEarnings: boolean;
	recordTracksEvent: RecordTracksEvent;
	hasReport: ( site: GatewaySite ) => boolean;
	onDownloadReport: ( site: GatewaySite ) => Promise< void >;
	onSetUp: ( siteId: number, gateway: PaymentGatewayId ) => void;
}

export default function CommissionsTable( {
	sites,
	earnings,
	isLoadingEarnings,
	recordTracksEvent,
	hasReport,
	onDownloadReport,
	onSetUp,
}: CommissionsTableProps ) {
	const [ isGeneratingReport, setIsGeneratingReport ] = useState( false );
	const { createInfoNotice, createErrorNotice } = useDispatch( noticesStore );

	const [ view, setView ] = useState< View >( {
		type: 'table',
		page: 1,
		perPage: 50,
		search: '',
		filters: [],
		titleField: 'site',
		fields: [
			'gateway',
			'transactions',
			'commissionsPaid',
			'timeframeCommissions',
			'status',
			'commissionEligibility',
		],
		layout: { styles: COLUMN_STYLES },
	} );

	const handleContinueSetup = useCallback(
		( site: GatewaySite ) => {
			recordTracksEvent( 'calypso_a4a_payment_gateways_continue_setup_click', {
				gateway: site.gateway,
			} );
			onSetUp( site.blogId, site.gateway );
		},
		[ recordTracksEvent, onSetUp ]
	);

	const fields = useMemo< Field< GatewaySite >[] >( () => {
		const siteData = ( item: GatewaySite ) => getSiteData( earnings[ item.gateway ], item.blogId );
		// A gateway without earnings data shows a dash, since a zero would read as no sales.
		const hasEarnings = ( item: GatewaySite ) => !! earnings[ item.gateway ];
		const isBlurred = ( item: GatewaySite ) => item.gateway === 'woopayments' && isLoadingEarnings;

		return [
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
				id: 'gateway',
				label: __( 'Gateway' ),
				type: 'text',
				elements: PAYMENT_GATEWAY_IDS.map( ( id ) => ( {
					value: id,
					label: PAYMENT_GATEWAYS[ id ].name,
				} ) ),
				filterBy: { operators: [ 'isAny' ], isPrimary: true },
				getValue: ( { item } ) => item.gateway,
				render: ( { item } ) => PAYMENT_GATEWAYS[ item.gateway ].name,
				enableHiding: false,
			},
			{
				id: 'transactions',
				label: __( 'Transactions' ),
				getValue: ( { item } ) => siteData( item ).transactions ?? 0,
				render: ( { item } ) => (
					<TextBlur isBlurred={ isBlurred( item ) } length={ 6 }>
						{ hasEarnings( item ) ? (
							formatNumber( siteData( item ).transactions ?? 0 )
						) : (
							<EmptyValue />
						) }
					</TextBlur>
				),
				enableHiding: false,
				enableSorting: false,
				filterBy: false,
			},
			{
				id: 'commissionsPaid',
				label: __( 'Commissions paid' ),
				getValue: ( { item } ) => siteData( item ).payout ?? 0,
				render: ( { item } ) => (
					<TextBlur isBlurred={ isBlurred( item ) } length={ 6 }>
						<CommissionsPaidColumn payout={ siteData( item ).payout } />
					</TextBlur>
				),
				enableHiding: false,
				enableSorting: false,
				filterBy: false,
			},
			{
				id: 'timeframeCommissions',
				label: __( 'Timeframe commissions' ),
				getValue: ( { item } ) => siteData( item ).estimatedPayout ?? 0,
				render: ( { item } ) => (
					<TextBlur isBlurred={ isBlurred( item ) } length={ 6 }>
						<TimeframeCommissionsColumn estimatedPayout={ siteData( item ).estimatedPayout } />
					</TextBlur>
				),
				enableHiding: false,
				enableSorting: false,
				filterBy: false,
			},
			{
				id: 'status',
				label: __( 'Status' ),
				getValue: ( { item } ) => item.state,
				render: ( { item } ) => (
					<StatusColumn site={ item } onContinueSetup={ handleContinueSetup } />
				),
				enableHiding: false,
				enableSorting: false,
				filterBy: false,
			},
			{
				id: 'commissionEligibility',
				label: __( 'Eligibility' ),
				getValue: () => '',
				render: ( { item } ) => (
					<EligibilityColumn site={ item } earnings={ earnings[ item.gateway ] } />
				),
				enableHiding: false,
				enableSorting: false,
				filterBy: false,
			},
		];
	}, [ earnings, isLoadingEarnings, handleContinueSetup ] );

	const { data, paginationInfo } = useMemo(
		() => filterSortAndPaginate( sites, view, fields ),
		[ sites, view, fields ]
	);

	const actions = useMemo< Action< GatewaySite >[] >(
		() => [
			{
				id: 'continue-setup',
				label: __( 'Continue setup' ),
				callback: ( [ site ] ) => handleContinueSetup( site ),
				isEligible: ( site ) => ! site.state,
			},
			{
				id: 'visit-wp-admin',
				label: __( 'Visit WP Admin' ),
				icon: external,
				callback: ( [ { siteUrl, state, gateway } ] ) => {
					recordTracksEvent( 'calypso_a4a_payment_gateways_visit_wp_admin', { gateway } );
					window.open(
						state === 'active'
							? PAYMENT_GATEWAYS[ gateway ].getSetupUrl( siteUrl )
							: getPluginInstallUrl( siteUrl, gateway ),
						'_blank'
					);
				},
				isEligible: ( { state } ) => state !== 'disconnected',
			},
			{
				id: 'download-commissions-report',
				label: __( 'Download commissions report' ),
				icon: download,
				callback: async ( [ site ] ) => {
					const { gateway } = site;
					setIsGeneratingReport( true );
					try {
						await onDownloadReport( site );
						recordTracksEvent( 'calypso_a4a_payment_gateways_download_report', { gateway } );
					} catch ( error ) {
						recordTracksEvent( 'calypso_a4a_payment_gateways_download_report_error', { gateway } );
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
				isEligible: hasReport,
			},
			{
				// Only this way round: moving a store from WooPayments to Stripe earns nothing.
				id: 'add-woopayments',
				label: __( 'Add WooPayments' ),
				callback: ( [ { blogId } ] ) => {
					recordTracksEvent( 'calypso_a4a_payment_gateways_add_to_row_click', {
						gateway: 'woopayments',
					} );
					onSetUp( blogId, 'woopayments' );
				},
				isEligible: ( { blogId, state } ) =>
					state === 'active' && ! getSiteGateways( sites, blogId ).includes( 'woopayments' ),
			},
		],
		[
			sites,
			hasReport,
			onSetUp,
			onDownloadReport,
			handleContinueSetup,
			recordTracksEvent,
			createInfoNotice,
			createErrorNotice,
		]
	);

	return (
		<>
			<DataViews< GatewaySite >
				data={ data }
				getItemId={ ( item ) => `${ item.gateway }-${ item.blogId }` }
				paginationInfo={ paginationInfo }
				fields={ fields }
				searchLabel={ __( 'Search by site' ) }
				actions={ actions }
				view={ view }
				onChangeView={ setView }
				defaultLayouts={ { table: {} } }
			>
				<Stack gap="sm" align="center" justify="space-between" className="dataviews__view-actions">
					<Stack gap="sm" align="center" justify="flex-start" wrap="wrap">
						<WPDataViews.Search />
						<WPDataViews.FiltersToggled />
					</Stack>
					<WPDataViews.ViewConfig />
				</Stack>
				<WPDataViews.Layout className="payment-gateways-commissions-table" />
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
