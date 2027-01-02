import {
	domainQuery,
	domainDnsMutation,
	domainDnsQuery,
	domainDnsEmailMutation,
	userPreferenceMutation,
	userPreferenceOptimisticMutation,
	userPreferenceQuery,
} from '@automattic/api-queries';
import { useMutation, useQuery, useSuspenseQuery } from '@tanstack/react-query';
import { useRouter } from '@tanstack/react-router';
import { Button } from '@wordpress/components';
import { DataViews, filterSortAndPaginate } from '@wordpress/dataviews';
import { createInterpolateElement } from '@wordpress/element';
import { __, sprintf } from '@wordpress/i18n';
import { Stack } from '@wordpress/ui';
import { useEffect, useState } from 'react';
import { useAnalytics } from '../../../../../app/analytics';
import Breadcrumbs from '../../../../../app/breadcrumbs';
import { PerformanceTrackerStop } from '../../../../../app/performance-tracking';
import { withSnackbar } from '../../../../../app/snackbars/with-snackbar';
import { DataViewsCard } from '../../../../../components/dataviews-card';
import { DataViewsEmptyStateLayout } from '../../../../../components/dataviews-empty-state-layout';
import InlineSupportLink from '../../../../../components/inline-support-link';
import Notice, { NoticeActionButton } from '../../../../../components/notice';
import { PageHeader } from '../../../../../components/page-header';
import PageLayout from '../../../../../components/page-layout';
import DnsActionsMenu from '../../../../../domains/dns/components/dns-actions-menu';
import DnsDescription from '../../../../../domains/dns/components/dns-description';
import DnsImportDialog from '../../../../../domains/dns/components/dns-import-dialog';
import { DomainDnsNameserversNotice } from '../../../../../domains/dns/components/dns-nameservers-notice';
import EmailSetup from '../../../../../domains/dns/components/email-setup';
import RestoreDefaultARecords from '../../../../../domains/dns/components/restore-default-a-records';
import RestoreDefaultCnameRecord from '../../../../../domains/dns/components/restore-default-cname-record';
import RestoreDefaultEmailRecords from '../../../../../domains/dns/components/restore-default-email-records';
import { useDnsActions } from '../../../../../domains/dns/dataviews/actions';
import { useDnsFields } from '../../../../../domains/dns/dataviews/fields';
import {
	hasDefaultARecords,
	hasDefaultCnameRecord,
	hasDefaultEmailRecords,
} from '../../../../../domains/dns/utils/default-records';
import { domainRoute } from '../route';
import { domainDnsAddRoute } from './add/route';
import type { DnsRecord } from '@automattic/api-core';
import type { ViewTable, View } from '@wordpress/dataviews';

function getDnsRecordId( record: DnsRecord ) {
	return `${ record.id }-${ record.name }`;
}

type DnsView = ViewTable;

type DefaultRecordsNoticePreference =
	`hosting-dashboard-domain-dns-default-${ 'a-records' | 'cname' }-notice-dismissed-${ string }`;

function useDefaultRecordsNoticeDismissal(
	preferenceName: DefaultRecordsNoticePreference,
	hasDefaultRecords: boolean
) {
	const { data: dismissedAt, isFetched } = useQuery( userPreferenceQuery( preferenceName ) );
	const { mutate: saveDismissal } = useMutation(
		withSnackbar( userPreferenceOptimisticMutation( preferenceName ), {
			error: __( 'Failed to dismiss the warning.' ),
		} )
	);
	const { mutate: clearDismissal, isPending: isClearing } = useMutation(
		userPreferenceMutation( preferenceName )
	);

	// Once the default records are back, however they got there, a later change to them
	// shows the warning again.
	useEffect( () => {
		if ( hasDefaultRecords && dismissedAt && ! isClearing ) {
			clearDismissal( undefined );
		}
	}, [ hasDefaultRecords, dismissedAt, isClearing, clearDismissal ] );

	return {
		isHidden: ! isFetched || !! dismissedAt,
		dismiss: () => saveDismissal( new Date().toISOString() ),
	};
}

const DEFAULT_VIEW: DnsView = {
	type: 'table',
	search: '',
	page: 1,
	perPage: 20,
	sort: {
		field: 'type',
		direction: 'asc',
	},
	fields: [ 'type', 'name', 'value' ],
	filters: [],
	layout: {
		styles: {
			name: { maxWidth: '140px', minWidth: '72px' },
		},
	},
};

const DEFAULT_LAYOUTS = {
	table: {},
};

export default function DomainDnsScreen() {
	const { domainName } = domainRoute.useParams();
	const router = useRouter();
	const { recordTracksEvent } = useAnalytics();
	const updateDnsMutation = useMutation(
		withSnackbar( domainDnsMutation( domainName ), {
			/* translators: %s is the domain name */
			success: sprintf( __( 'Default A records restored for %s.' ), domainName ),
			error: { source: 'server' },
		} )
	);
	const restoreDefaultCnameRecordMutation = useMutation(
		withSnackbar( domainDnsMutation( domainName ), {
			/* translators: %s is the domain name */
			success: sprintf( __( 'Default CNAME record restored for %s.' ), domainName ),
			error: { source: 'server' },
		} )
	);
	const restoreDefaultEmailRecordsMutation = useMutation(
		withSnackbar( domainDnsEmailMutation( domainName ), {
			/* translators: %s is the domain name */
			success: sprintf( __( 'Default email DNS records restored for %s.' ), domainName ),
			error: { source: 'server' },
		} )
	);

	const { data: domain } = useSuspenseQuery( domainQuery( domainName ) );
	const { data: dnsData, isLoading, isFetching } = useQuery( domainDnsQuery( domainName ) );
	const [ isRestoreDefaultARecordsDialogOpen, setIsRestoreDefaultARecordsDialogOpen ] =
		useState( false );
	const [ isRestoreDefaultCnameRecordDialogOpen, setIsRestoreDefaultCnameRecordDialogOpen ] =
		useState( false );
	const [ isRestoreDefaultEmailRecordsDialogOpen, setIsRestoreDefaultEmailRecordsDialogOpen ] =
		useState( false );
	const [ isImportDialogOpen, setIsImportDialogOpen ] = useState( false );
	const [ importedRecords, setImportedRecords ] = useState< DnsRecord[] >( [] );

	const actions = useDnsActions();
	const fields = useDnsFields( domainName );
	const [ view, setView ] = useState< DnsView >( DEFAULT_VIEW );

	const hasDefaultARecordsValue = hasDefaultARecords( dnsData?.records ?? [] );
	const hasDefaultCnameRecordValue = hasDefaultCnameRecord( dnsData?.records ?? [], domainName );
	const hasDefaultEmailRecordsValue = hasDefaultEmailRecords( dnsData?.records ?? [], domainName );

	// `isFetching` keeps stale cached records from clearing a dismissal.
	const aRecordsNoticeDismissal = useDefaultRecordsNoticeDismissal(
		`hosting-dashboard-domain-dns-default-a-records-notice-dismissed-${ domainName }`,
		! isFetching && hasDefaultARecordsValue
	);
	const cnameRecordNoticeDismissal = useDefaultRecordsNoticeDismissal(
		`hosting-dashboard-domain-dns-default-cname-notice-dismissed-${ domainName }`,
		! isFetching && hasDefaultCnameRecordValue
	);

	const { data: filteredData, paginationInfo } = filterSortAndPaginate(
		dnsData?.records ?? [],
		view,
		fields
	);

	const closeImportDialog = () => {
		setIsImportDialogOpen( false );
		setImportedRecords( [] );
	};

	const handleRestoreDefaultARecords = () => {
		const recordsToRemove = dnsData?.records?.filter(
			( record ) =>
				record.domain === record.name.replace( /\.$/, '' ) &&
				[ 'A', 'AAAA' ].includes( record.type )
		);

		recordTracksEvent( 'calypso_dashboard_domain_dns_restore_default_a_records', {
			domain: domainName,
		} );

		updateDnsMutation.mutate(
			{
				recordsToRemove,
				restoreDefaultARecords: true,
			},
			{
				onSuccess: () => {
					recordTracksEvent( 'calypso_dashboard_domain_dns_restore_default_a_records_success', {
						domain: domainName,
					} );
				},
				onError: ( error ) => {
					recordTracksEvent( 'calypso_dashboard_domain_dns_restore_default_a_records_failure', {
						domain: domainName,
						error_message: error.message,
					} );
				},
				onSettled: () => {
					setIsRestoreDefaultARecordsDialogOpen( false );
				},
			}
		);
	};

	const handleRestoreDefaultCnameRecord = () => {
		const recordsToRemove = dnsData?.records?.filter(
			( record ) =>
				record.domain !== record.name.replace( /\.$/, '' ) &&
				'CNAME' === record.type &&
				'www' === record.name
		);
		const recordsToAdd = [
			{
				type: 'CNAME',
				data: `${ domainName }.`,
				name: 'www',
			},
		];

		recordTracksEvent( 'calypso_dashboard_domain_dns_restore_default_cname_record', {
			domain: domainName,
		} );

		restoreDefaultCnameRecordMutation.mutate(
			{
				recordsToRemove,
				recordsToAdd: recordsToAdd as DnsRecord[],
			},
			{
				onSuccess: () => {
					recordTracksEvent( 'calypso_dashboard_domain_dns_restore_default_cname_record_success', {
						domain: domainName,
					} );
				},
				onError: ( error ) => {
					recordTracksEvent( 'calypso_dashboard_domain_dns_restore_default_cname_record_failure', {
						domain: domainName,
						error_message: error.message,
					} );
				},
				onSettled: () => {
					setIsRestoreDefaultCnameRecordDialogOpen( false );
				},
			}
		);
	};

	const handleRestoreDefaultEmailRecords = () => {
		recordTracksEvent( 'calypso_dashboard_domain_dns_restore_default_email_records', {
			domain: domainName,
		} );

		restoreDefaultEmailRecordsMutation.mutate( undefined, {
			onSuccess: () => {
				recordTracksEvent( 'calypso_dashboard_domain_dns_restore_default_email_records_success', {
					domain: domainName,
				} );
			},
			onError: ( error ) => {
				recordTracksEvent( 'calypso_dashboard_domain_dns_restore_default_email_records_failure', {
					domain: domainName,
					error_message: error.message,
				} );
			},
			onSettled: () => {
				setIsRestoreDefaultEmailRecordsDialogOpen( false );
			},
		} );
	};

	const renderDefaultARecordsNotice = () => {
		// Only judge whether the default records are missing once we have records we
		// trust. The route loader prefetches the DNS query, so by the time this
		// component mounts the cache often already holds (possibly stale) records and
		// `isLoading` is false; a background refetch then runs because of `staleTime: 0`.
		// Gating on `isFetching` — which is true during both the initial load and any
		// background revalidation — prevents the warning from flashing against stale or
		// not-yet-loaded data, matching the legacy "hide while requesting" behavior.
		if (
			isFetching ||
			! domain.has_wpcom_nameservers ||
			hasDefaultARecordsValue ||
			aRecordsNoticeDismissal.isHidden
		) {
			return null;
		}

		const onClose = () => {
			recordTracksEvent( 'calypso_dashboard_domain_dns_default_a_records_notice_dismiss', {
				domain: domainName,
			} );
			aRecordsNoticeDismissal.dismiss();
		};

		return (
			<Notice
				variant="warning"
				title={ __( 'Your domain is not using default A records' ) }
				onClose={ onClose }
				actions={
					<NoticeActionButton
						variant="solid"
						onClick={ () => {
							recordTracksEvent(
								'calypso_dashboard_domain_dns_default_a_records_notice_restore_click',
								{ domain: domainName }
							);
							setIsRestoreDefaultARecordsDialogOpen( true );
						} }
					>
						{ __( 'Restore default A records' ) }
					</NoticeActionButton>
				}
			>
				{ createInterpolateElement(
					domain.is_gravatar_domain
						? __(
								'This means it may not be pointing to your Gravatar profile correctly. <learnMoreLink />'
							)
						: __(
								'This means it may not be pointing to your WordPress.com site correctly. <learnMoreLink />'
							),
					{
						learnMoreLink: <InlineSupportLink supportContext="dns_default_records" />,
					}
				) }
			</Notice>
		);
	};

	const renderDefaultCnameRecordNotice = () => {
		if (
			isFetching ||
			! domain.has_wpcom_nameservers ||
			hasDefaultCnameRecordValue ||
			cnameRecordNoticeDismissal.isHidden
		) {
			return null;
		}

		return (
			<Notice
				variant="warning"
				title={ __( 'Your domain is not using the default WWW CNAME record' ) }
				onClose={ () => {
					recordTracksEvent( 'calypso_dashboard_domain_dns_default_cname_record_notice_dismiss', {
						domain: domainName,
					} );
					cnameRecordNoticeDismissal.dismiss();
				} }
				actions={
					<NoticeActionButton
						variant="solid"
						onClick={ () => {
							recordTracksEvent(
								'calypso_dashboard_domain_dns_default_cname_record_notice_restore_click',
								{ domain: domainName }
							);
							setIsRestoreDefaultCnameRecordDialogOpen( true );
						} }
					>
						{ __( 'Restore default CNAME record' ) }
					</NoticeActionButton>
				}
			>
				{ createInterpolateElement(
					__(
						'This means your WordPress.com site may not be reached correctly using the www prefix. <learnMoreLink />'
					),
					{
						learnMoreLink: <InlineSupportLink supportContext="dns_default_records" />,
					}
				) }
			</Notice>
		);
	};

	const renderDnsRecordsExplanationNotice = () => {
		return (
			<Notice title={ __( 'What are DNS records used for?' ) }>
				{ createInterpolateElement(
					__(
						'Custom DNS records allow you to connect your domain to third-party services that are not hosted on WordPress.com, such as an email provider. <learnMoreLink />'
					),
					{
						learnMoreLink: <InlineSupportLink supportContext="manage-your-dns-records" />,
					}
				) }
			</Notice>
		);
	};

	return (
		<PageLayout
			size="small"
			header={
				<Stack direction="column" gap="sm">
					<PageHeader
						prefix={ <Breadcrumbs length={ 2 } /> }
						actions={
							<>
								<Button
									variant="primary"
									onClick={ () => {
										router.navigate( {
											to: domainDnsAddRoute.fullPath,
											params: { domainName },
										} );
									} }
									__next40pxDefaultSize
								>
									{ __( 'Add record' ) }
								</Button>
								<PageHeader.ActionMenu>
									<DnsActionsMenu
										domainName={ domainName }
										hasDefaultARecords={ hasDefaultARecordsValue }
										hasDefaultCnameRecord={ hasDefaultCnameRecordValue }
										hasDefaultEmailRecords={ hasDefaultEmailRecordsValue }
										onRecordsImported={ ( data ) => {
											setImportedRecords( data );
											setIsImportDialogOpen( true );
										} }
										onRestoreDefaultARecords={ () => setIsRestoreDefaultARecordsDialogOpen( true ) }
										onRestoreDefaultCnameRecord={ () =>
											setIsRestoreDefaultCnameRecordDialogOpen( true )
										}
										onRestoreDefaultEmailRecords={ () =>
											setIsRestoreDefaultEmailRecordsDialogOpen( true )
										}
									/>
								</PageHeader.ActionMenu>
							</>
						}
						description={ <DnsDescription /> }
					/>
				</Stack>
			}
		>
			{ renderDnsRecordsExplanationNotice() }
			<DomainDnsNameserversNotice domainName={ domainName } domain={ domain } />
			{ renderDefaultARecordsNotice() }
			{ renderDefaultCnameRecordNotice() }
			{ ! isLoading && <PerformanceTrackerStop /> }
			{ dnsData?.records?.length === 0 && ! isLoading ? (
				<DataViewsEmptyStateLayout
					isCompact
					title={ __( 'This domain has no DNS records' ) }
					description={ __(
						'Add a record, or restore the default records from the three dots menu.'
					) }
				/>
			) : (
				<DataViewsCard>
					<DataViews< DnsRecord >
						data={ filteredData || [] }
						fields={ fields }
						onChangeView={ ( view: View ) => setView( view as DnsView ) }
						search
						view={ view }
						actions={ actions }
						paginationInfo={ paginationInfo }
						getItemId={ getDnsRecordId }
						isLoading={ isLoading }
						defaultLayouts={ DEFAULT_LAYOUTS }
						empty={
							view.search || view.filters?.length ? (
								<DataViewsEmptyStateLayout
									isBorderless
									isCompact
									title={
										view.search
											? __( 'No DNS records match your search' )
											: __( 'No DNS records match your filters' )
									}
									description={
										view.search
											? __( 'Try a different search term.' )
											: __( 'Try different filters, or reset them.' )
									}
								/>
							) : undefined
						}
					/>
				</DataViewsCard>
			) }
			{ domain.has_wpcom_nameservers && <EmailSetup /> }
			<RestoreDefaultARecords
				onConfirm={ handleRestoreDefaultARecords }
				onCancel={ () => setIsRestoreDefaultARecordsDialogOpen( false ) }
				isBusy={ updateDnsMutation.isPending }
				isGravatarDomain={ domain.is_gravatar_domain ?? false }
				isOpen={ isRestoreDefaultARecordsDialogOpen }
			/>
			<RestoreDefaultCnameRecord
				onConfirm={ handleRestoreDefaultCnameRecord }
				onCancel={ () => setIsRestoreDefaultCnameRecordDialogOpen( false ) }
				isBusy={ restoreDefaultCnameRecordMutation.isPending }
				isOpen={ isRestoreDefaultCnameRecordDialogOpen }
			/>
			<RestoreDefaultEmailRecords
				onConfirm={ handleRestoreDefaultEmailRecords }
				onCancel={ () => setIsRestoreDefaultEmailRecordsDialogOpen( false ) }
				isBusy={ restoreDefaultEmailRecordsMutation.isPending }
				isOpen={ isRestoreDefaultEmailRecordsDialogOpen }
			/>
			{ isImportDialogOpen && (
				<DnsImportDialog
					isOpen={ isImportDialogOpen }
					domainName={ domainName }
					records={ importedRecords }
					onConfirm={ closeImportDialog }
					onCancel={ closeImportDialog }
				/>
			) }
		</PageLayout>
	);
}
