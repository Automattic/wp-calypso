import { DomainSubtype } from '@automattic/api-core';
import { domainQuery } from '@automattic/api-queries';
import config from '@automattic/calypso-config';
import { useSuspenseQuery } from '@tanstack/react-query';
import { __ } from '@wordpress/i18n';
import Breadcrumbs from '../../../../../app/breadcrumbs';
import { PerformanceTrackerStop } from '../../../../../app/performance-tracking';
import { domainRoute } from '../../../../../app/router/domains';
import { PageHeader } from '../../../../../components/page-header';
import PageLayout from '../../../../../components/page-layout';
import InboundTransfer from '../../../../../domains/transfer/components/inbound-transfer';
import OutboundTransfer from '../../../../../domains/transfer/components/outbound-transfer';

export default function DomainTransfer() {
	const { domainName } = domainRoute.useParams();
	const { data: domain } = useSuspenseQuery( domainQuery( domainName ) );
	const isInboundTransfer = domain.subtype.id === DomainSubtype.DOMAIN_TRANSFER;
	const isDomainTransferRedesignEnabled = config.isEnabled( 'domain-transfer-redesign' );

	const isNewInboundTransferExperience = isDomainTransferRedesignEnabled && isInboundTransfer;

	return (
		<PageLayout
			size="small"
			header={
				<PageHeader
					prefix={ <Breadcrumbs length={ 2 } /> }
					title={ __( 'Transfer' ) }
					description={
						! isNewInboundTransferExperience
							? __( 'Transfer this domain to another site or WordPress.com user.' )
							: undefined
					}
				/>
			}
		>
			{ isNewInboundTransferExperience ? (
				<InboundTransfer domain={ domain } />
			) : (
				<OutboundTransfer domain={ domain } />
			) }
			<PerformanceTrackerStop />
		</PageLayout>
	);
}
