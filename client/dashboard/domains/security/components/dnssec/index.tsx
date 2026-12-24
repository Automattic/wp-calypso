import { domainDnssecMutation } from '@automattic/api-queries';
import { useMutation } from '@tanstack/react-query';
import { ToggleControl } from '@wordpress/components';
import { createInterpolateElement } from '@wordpress/element';
import { __, sprintf } from '@wordpress/i18n';
import { Stack } from '@wordpress/ui';
import { useAnalytics } from '../../../../app/analytics';
import { withSnackbar } from '../../../../app/snackbars/with-snackbar';
import { Card, CardBody } from '../../../../components/card';
import InlineSupportLink from '../../../../components/inline-support-link';
import { SectionHeader } from '../../../../components/section-header';
import { Text } from '../../../../components/text';
import { DnsSecCustomKeyForm } from '../dnssec-custom-key-form';
import { DnsSecRecordTextarea } from '../dnssec-record-textarea';
import type { Domain } from '@automattic/api-core';

interface DnsSecProps {
	domainName: string;
	domain: Domain;
}

export default function DnsSec( { domainName, domain }: DnsSecProps ) {
	const { recordTracksEvent } = useAnalytics();
	const mutation = useMutation(
		withSnackbar( domainDnssecMutation( domainName ), {
			/* translators: %s is the domain name */
			success: sprintf( __( 'DNSSEC setting for %s saved.' ), domainName ),
			error: { source: 'server' },
		} )
	);

	const { isPending } = mutation;

	const isDnssecEnabled = domain.is_dnssec_enabled ?? false;

	const handleToggleChange = ( enabled: boolean ) => {
		// Track the toggle action

		recordTracksEvent( 'calypso_dashboard_domain_dnssec_toggle', {
			domain: domainName,
			dnssec_enabled: enabled,
		} );

		mutation.mutate( enabled, {
			onSuccess: () => {
				// Track success
				recordTracksEvent( 'calypso_dashboard_domain_dnssec_toggle_success', {
					domain: domainName,
					dnssec_enabled: enabled,
				} );
			},
			onError: ( error: Error ) => {
				// Track failure
				recordTracksEvent( 'calypso_dashboard_domain_dnssec_toggle_failure', {
					domain: domainName,
					dnssec_enabled: enabled,
					error_message: error.message,
				} );
			},
		} );
	};

	return (
		<Card>
			<CardBody>
				<Stack direction="column" gap="lg">
					<SectionHeader
						title={ __( 'DNSSEC' ) }
						description={ createInterpolateElement(
							__(
								'A security feature that helps protect your domain from DNS hijacking. <learnMoreLink />'
							),
							{ learnMoreLink: <InlineSupportLink supportContext="domain-dnssec" /> }
						) }
						level={ 3 }
					/>
					{ ! domain.is_dnssec_supported && (
						<Text>{ __( 'DNSSEC is not supported for this domain.' ) }</Text>
					) }
					{ domain.is_dnssec_supported && ! domain.has_wpcom_nameservers && (
						<DnsSecCustomKeyForm domainName={ domainName } domain={ domain } />
					) }
					{ domain.is_dnssec_supported && domain.has_wpcom_nameservers && (
						<Stack direction="column" gap="lg">
							<Stack gap="sm" align="center" justify="flex-start">
								<ToggleControl
									__nextHasNoMarginBottom
									checked={ isDnssecEnabled }
									onChange={ ( checked ) => handleToggleChange( checked ) }
									disabled={ isPending }
									label={ isDnssecEnabled ? __( 'Disable DNSSEC' ) : __( 'Enable DNSSEC' ) }
								/>
							</Stack>
							{ isDnssecEnabled && (
								<Stack direction="column" gap="md">
									{ domain.dnssec_records?.dnskey?.map( ( dnskey, index ) => (
										<DnsSecRecordTextarea
											key={ `dnskey-${ index }` }
											value={ dnskey }
											label={ __( 'DNSKEY record' ) }
										/>
									) ) }
									{ domain.dnssec_records?.ds_data?.map( ( dsRecord, index ) => (
										<DnsSecRecordTextarea
											key={ `ds-${ index }` }
											value={ dsRecord }
											label={ __( 'Delegation Signer (DS) record' ) }
										/>
									) ) }
								</Stack>
							) }
						</Stack>
					) }
				</Stack>
			</CardBody>
		</Card>
	);
}
