import { domainDnsMutation, domainDnsQuery, domainQuery } from '@automattic/api-queries';
import { useMutation, useSuspenseQuery } from '@tanstack/react-query';
import { useNavigate } from '@tanstack/react-router';
import { __, sprintf } from '@wordpress/i18n';
import { useCallback, useEffect } from 'react';
import Breadcrumbs from '../../../../../../app/breadcrumbs';
import { domainRoute } from '../../../../../../app/router/domains';
import { withSnackbar } from '../../../../../../app/snackbars/with-snackbar';
import { PageHeader } from '../../../../../../components/page-header';
import PageLayout from '../../../../../../components/page-layout';
import DnsDescription from '../../../../../../domains/dns/components/dns-description';
import { DomainDnsNameserversNotice } from '../../../../../../domains/dns/components/dns-nameservers-notice';
import DNSRecordForm from '../../../../../../domains/dns/components/dns-record-form';
import { DNS_RECORD_CONFIGS } from '../../../../../../domains/dns/records/dns-record-configs';
import { getProcessedRecord } from '../../../../../../domains/dns/utils/records';
import type {
	DnsRecordTypeFormData,
	DnsRecordFormData,
} from '../../../../../../domains/dns/records/dns-record-configs';
import type { DnsRecord } from '@automattic/api-core';

export default function DomainEditDNS() {
	const navigate = useNavigate();
	const { domainName } = domainRoute.useParams();
	const { data: domain } = useSuspenseQuery( domainQuery( domainName ) );
	const { recordId } = domainRoute.useSearch();
	const mutation = useMutation(
		withSnackbar( domainDnsMutation( domainName ), {
			/* translators: %s is the domain name */
			success: sprintf( __( 'DNS record updated successfully for %s.' ), domainName ),
			error: { source: 'server' },
		} )
	);

	const { data: dnsRecords } = useSuspenseQuery( domainDnsQuery( domainName ) );

	const navigateToDNSOverviewPage = useCallback( () => {
		navigate( {
			to: '/domains/$domainName/dns',
			params: { domainName },
		} );
	}, [ navigate, domainName ] );

	const record = dnsRecords.records.find( ( r ) => r.id === recordId );

	useEffect( () => {
		// Handle the case where the record no longer exists (e.g., after mutation invalidates the query)
		if ( ! record ) {
			navigateToDNSOverviewPage();
		}
	}, [ record, navigateToDNSOverviewPage ] );

	if ( ! record ) {
		return null;
	}

	const recordToEdit = getProcessedRecord( record );

	const handleSubmit = ( typeFormData: DnsRecordTypeFormData, formData: DnsRecordFormData ) => {
		const config = DNS_RECORD_CONFIGS[ typeFormData.type ];
		const recordToAdd = config.transformData( formData, domainName, typeFormData.type );

		const recordsToAdd: DnsRecord[] = [ recordToAdd ];
		const recordsToRemove: DnsRecord[] = [ record ];

		mutation.mutate(
			{ recordsToAdd, recordsToRemove },
			{ onSuccess: () => navigateToDNSOverviewPage() }
		);
	};

	return (
		<PageLayout
			size="small"
			header={
				<PageHeader prefix={ <Breadcrumbs length={ 3 } /> } description={ <DnsDescription /> } />
			}
		>
			<DomainDnsNameserversNotice domainName={ domainName } domain={ domain } />
			<DNSRecordForm
				domainName={ domainName }
				isBusy={ mutation.isPending }
				submitButtonText={ __( 'Update DNS record' ) }
				onSubmit={ handleSubmit }
				recordToEdit={ recordToEdit }
				navigateToDNSOverviewPage={ navigateToDNSOverviewPage }
			/>
		</PageLayout>
	);
}
