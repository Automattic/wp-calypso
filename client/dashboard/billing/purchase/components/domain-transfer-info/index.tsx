import {
	DomainProductSlugs,
	DomainTransferStatus,
	useMyDomainInputMode,
} from '@automattic/api-core';
import { domainQuery } from '@automattic/api-queries';
import { domainManagementEdit, domainUseMyDomain } from '@automattic/domains-table/src/utils/paths';
import { INCOMING_DOMAIN_TRANSFER_STATUSES_IN_PROGRESS } from '@automattic/urls';
import { useQuery } from '@tanstack/react-query';
import { __experimentalText as Text } from '@wordpress/components';
import { createInterpolateElement } from '@wordpress/element';
import { __ } from '@wordpress/i18n';
import { Link } from '@wordpress/ui';
import { useLocale } from '../../../../app/locale';
import { formatDate } from '../../../../utils/datetime';
import { wpcomLink } from '../../../../utils/link';
import type { Purchase } from '@automattic/api-core';

export function DomainTransferInfo( { purchase }: { purchase: Purchase } ) {
	const locale = useLocale();
	const { data: domain } = useQuery( {
		...domainQuery( purchase?.meta ?? '' ),
		enabled: Boolean( purchase.meta ),
	} );
	if ( purchase.product_slug !== DomainProductSlugs.TRANSFER_IN ) {
		return null;
	}
	if ( ! domain ) {
		return null;
	}

	let transferEndDate = null;
	if ( domain.transfer_start_date ) {
		transferEndDate = new Date( domain.transfer_start_date );
		transferEndDate.setDate( transferEndDate.getDate() + 7 ); // Add 7 days.
		transferEndDate = transferEndDate.toISOString();
	}

	if ( domain.last_transfer_error && purchase.site_slug ) {
		return (
			<Text>
				{ createInterpolateElement(
					__(
						'There was an error when initiating your domain transfer. Please <a>see the details or retry</a>.'
					),
					{
						a: (
							<Link
								href={ wpcomLink(
									domainManagementEdit( purchase.site_slug, domain.domain, null )
								) }
							/>
						),
					}
				) }
			</Text>
		);
	}

	if (
		domain.transfer_status === DomainTransferStatus.PENDING_START &&
		purchase.site_slug &&
		purchase.meta
	) {
		return (
			<Text>
				{ createInterpolateElement(
					__( 'You need to <a>start the domain transfer</a> for your domain.' ),
					{
						a: (
							<Link
								href={ wpcomLink(
									domainUseMyDomain(
										purchase.site_slug,
										purchase.meta,
										useMyDomainInputMode.startPendingTransfer
									)
								) }
							/>
						),
					}
				) }
			</Text>
		);
	}

	if ( domain.transfer_status === DomainTransferStatus.CANCELLED ) {
		return (
			<Text>
				{ createInterpolateElement( __( 'Transfer failed. Learn the possible <ReasonsWhy />.' ), {
					LearnMore: (
						<Link
							openInNewTab
							href={ INCOMING_DOMAIN_TRANSFER_STATUSES_IN_PROGRESS }
							rel="noopener noreferrer"
						>
							{ __( 'reasons why' ) }
						</Link>
					),
				} ) }
			</Text>
		);
	}

	if ( domain.transfer_status === DomainTransferStatus.PENDING_REGISTRY && transferEndDate ) {
		return (
			<Text>
				{ createInterpolateElement(
					__(
						'The transfer should complete by <TransferFinishDate />. We are waiting for authorization from your current domain provider to proceed. <LearnMore />'
					),
					{
						TransferFinishDate: (
							<strong>
								{ formatDate( new Date( transferEndDate ), locale, { dateStyle: 'long' } ) }
							</strong>
						),
						LearnMore: (
							<Link
								openInNewTab
								href={ INCOMING_DOMAIN_TRANSFER_STATUSES_IN_PROGRESS }
								rel="noopener noreferrer"
							>
								{ __( 'Learn more' ) }
							</Link>
						),
					}
				) }
			</Text>
		);
	}

	if ( domain.transfer_status === DomainTransferStatus.PENDING_REGISTRY ) {
		return (
			<Text>
				{ createInterpolateElement(
					__(
						'We are waiting for authorization from your current domain provider to proceed. <LearnMore />'
					),
					{
						LearnMore: (
							<Link
								openInNewTab
								href={ INCOMING_DOMAIN_TRANSFER_STATUSES_IN_PROGRESS }
								rel="noopener noreferrer"
							>
								{ __( 'Learn more' ) }
							</Link>
						),
					}
				) }
			</Text>
		);
	}

	if ( transferEndDate ) {
		return (
			<Text>
				{ createInterpolateElement(
					__( 'The transfer should complete by <TransferFinishDate />. <LearnMore />' ),
					{
						TransferFinishDate: (
							<strong>
								{ formatDate( new Date( transferEndDate ), locale, { dateStyle: 'long' } ) }
							</strong>
						),
						LearnMore: (
							<Link
								openInNewTab
								href={ INCOMING_DOMAIN_TRANSFER_STATUSES_IN_PROGRESS }
								rel="noopener noreferrer"
							>
								{ __( 'Learn more' ) }
							</Link>
						),
					}
				) }
			</Text>
		);
	}

	return null;
}
