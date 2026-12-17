import { DomainSubtype, DomainTransferStatus, type Domain } from '@automattic/api-core';
import {
	autoProvisionSslCertificateMutation,
	domainQuery,
	sslDetailsQuery,
	userPreferenceMutation,
	userPreferenceQuery,
} from '@automattic/api-queries';
import { useMutation, useQuery } from '@tanstack/react-query';
import { __ } from '@wordpress/i18n';
import { useEffect, useRef, useState } from 'react';
import { useAnalytics } from '../../../../app/analytics';
import Notice from '../../../../components/notice';
import { isCompletedTransferNotPointingToWpcom } from '../../../transfer/components/point-to-wpcom-notice';

// Matches the domains DomainOverviewSslStatus gives a certificate badge to. The others have no
// certificate for us to issue, and an expired domain must be renewed first.
function isEligible( domain: Domain ) {
	return (
		!! domain.ssl_status &&
		! domain.expired &&
		domain.transfer_status !== DomainTransferStatus.PENDING_ASYNC &&
		( domain.subtype.id === DomainSubtype.DOMAIN_CONNECTION ||
			domain.subtype.id === DomainSubtype.DOMAIN_REGISTRATION ) &&
		! isCompletedTransferNotPointingToWpcom( domain ) &&
		! domain.pending_registration &&
		! domain.pending_registration_at_registry
	);
}

function needsCertificate( domain: Domain ) {
	return (
		isEligible( domain ) && ( domain.ssl_status === 'pending' || domain.ssl_status === 'failed' )
	);
}

export default function SslAutoProvisionNotice( { domain }: { domain: Domain } ) {
	const { domain: domainName, ssl_status: sslStatus } = domain;
	const isDomainEligible = isEligible( domain );
	const preferenceName =
		`hosting-dashboard-ssl-auto-provision-notice-dismissed-${ domainName }` as const;

	const { recordTracksEvent } = useAnalytics();
	const autoProvisionMutation = autoProvisionSslCertificateMutation( domainName );
	const autoProvision = useMutation( {
		...autoProvisionMutation,
		// The request can take up to 2 minutes. Callbacks passed to `mutate()` don't run after
		// the customer leaves the overview, so record the success here.
		onSuccess: ( ...args ) => {
			autoProvisionMutation.onSuccess?.( ...args );
			const [ result ] = args;
			if ( result.status === 'certificate_provisioned' ) {
				recordTracksEvent( 'calypso_dashboard_domain_ssl_auto_provision_success', {
					domain_name: domainName,
				} );
			}
		},
	} );
	const { mutate: autoProvisionMutate } = autoProvision;
	const hasTriggered = useRef( false );

	// The `domain` prop can come from the persisted query cache, which is up to a day old. Only a
	// status fetched during this visit says whether the certificate still needs a retry.
	const {
		data: fetchedDomain,
		isSuccess: isDomainFetched,
		isFetchedAfterMount: isDomainFetchedAfterMount,
	} = useQuery( { ...domainQuery( domainName ), enabled: needsCertificate( domain ) } );
	const freshDomain = isDomainFetched && isDomainFetchedAfterMount ? fetchedDomain : undefined;
	const retryStatus =
		freshDomain && needsCertificate( freshDomain ) ? freshDomain.ssl_status : undefined;
	const [ isDismissed, setIsDismissed ] = useState( false );

	// Once the certificate is issued the domain reports `active`, and only the SSL details say
	// whether an automatic retry issued it.
	const { data: sslDetails } = useQuery( {
		...sslDetailsQuery( domainName ),
		enabled: isDomainEligible && sslStatus === 'active',
	} );

	const isProvisioned = autoProvision.data?.status === 'certificate_provisioned';
	const provisionedAt = isProvisioned ? autoProvision.data?.data?.auto_provisioned_at : undefined;
	// A disabled query still returns cached data, so apply the same gate as `enabled` above.
	const autoProvisionedAt =
		provisionedAt ??
		( isDomainEligible && sslStatus === 'active' ? sslDetails?.auto_provisioned_at : undefined );
	const hasSuccess = isProvisioned || !! autoProvisionedAt;

	const { data: dismissedAt, isPending: isDismissedAtPending } = useQuery( {
		...userPreferenceQuery( preferenceName ),
		enabled: hasSuccess,
	} );
	const { mutate: updateDismissedAt } = useMutation( userPreferenceMutation( preferenceName ) );

	useEffect( () => {
		if ( ! retryStatus || hasTriggered.current ) {
			return;
		}
		hasTriggered.current = true;

		recordTracksEvent( 'calypso_dashboard_domain_ssl_auto_provision_trigger', {
			domain_name: domainName,
			ssl_status: retryStatus,
		} );
		autoProvisionMutate();
	}, [ retryStatus, domainName, autoProvisionMutate, recordTracksEvent ] );

	if ( autoProvision.isPending ) {
		return (
			<Notice variant="info">
				{ __( 'We’re retrying to provision your SSL certificate right now.' ) }
			</Notice>
		);
	}

	if (
		! hasSuccess ||
		isDismissed ||
		isDismissedAtPending ||
		( autoProvisionedAt !== undefined && dismissedAt === autoProvisionedAt )
	) {
		return null;
	}

	return (
		<Notice
			variant="success"
			title={ __( 'SSL certificate issued' ) }
			onClose={ () => {
				recordTracksEvent( 'calypso_dashboard_domain_ssl_auto_provision_notice_dismiss', {
					domain_name: domainName,
				} );
				setIsDismissed( true );
				// Saving `undefined` deletes the preference.
				if ( autoProvisionedAt !== undefined ) {
					updateDismissedAt( autoProvisionedAt );
				}
			} }
		>
			{ __(
				'Your domain now has an SSL certificate, so your site loads over a secure connection.'
			) }
		</Notice>
	);
}
