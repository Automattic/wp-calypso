import { domainQuery, sslDetailsOrNullQuery } from '@automattic/api-queries';
import { useSuspenseQuery } from '@tanstack/react-query';
import { __ } from '@wordpress/i18n';
import Breadcrumbs from '../../../../../app/breadcrumbs';
import { PerformanceTrackerStop } from '../../../../../app/performance-tracking';
import { Notice, NoticeActionButton } from '../../../../../components/notice';
import { PageHeader } from '../../../../../components/page-header';
import PageLayout from '../../../../../components/page-layout';
import { TLDMaintenanceNotice } from '../../../../../domains/components/maintenance-notice';
import DnsSec from '../../../../../domains/security/components/dnssec';
import { DnsSecNameserversNotice } from '../../../../../domains/security/components/dnssec-nameservers-notice';
import SslCertificate from '../../../../../domains/security/components/ssl-certificate';
import { isTldInMaintenance } from '../../../../../utils/domain';
import { domainRoute } from '../route';
import type { SslDetails } from '@automattic/api-core';

const NO_SSL_DETAILS: SslDetails = {
	certificate_provisioned: false,
	is_newly_registered: false,
	is_expired: false,
};

export default function DomainSecurityScreen() {
	const { domainName } = domainRoute.useParams();
	const {
		data: domain,
		isRefetchError,
		isPaused,
		isFetching,
		refetch,
	} = useSuspenseQuery( domainQuery( domainName ) );
	const { data: sslDetails } = useSuspenseQuery( sslDetailsOrNullQuery( domainName ) );

	const isInMaintenance = isTldInMaintenance( domain );

	return (
		<PageLayout
			size="small"
			header={
				<PageHeader
					prefix={ <Breadcrumbs length={ 2 } /> }
					description={ __(
						'Manage security settings for your domain, including SSL certificates.'
					) }
				/>
			}
			notices={ isInMaintenance ? <TLDMaintenanceNotice showGoBackLink={ false } /> : undefined }
		>
			{ ! isInMaintenance && (
				<>
					<DnsSecNameserversNotice domainName={ domainName } domain={ domain } />
					<SslCertificate
						domainName={ domainName }
						domain={ domain }
						sslDetails={
							sslDetails ?? {
								...NO_SSL_DETAILS,
								is_newly_registered: domain.ssl_status === 'newly_registered',
							}
						}
					/>
					{ isRefetchError || isPaused ? (
						<Notice
							variant="warning"
							actions={
								<NoticeActionButton
									variant="solid"
									disabled={ isFetching }
									onClick={ () => refetch() }
								>
									{ __( 'Retry' ) }
								</NoticeActionButton>
							}
						>
							{ __( 'We couldn’t refresh your DNSSEC records. Try again before making changes.' ) }
						</Notice>
					) : (
						<DnsSec domainName={ domainName } domain={ domain } />
					) }
				</>
			) }
			<PerformanceTrackerStop />
		</PageLayout>
	);
}
