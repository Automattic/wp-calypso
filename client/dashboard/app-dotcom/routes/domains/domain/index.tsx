import { DomainSubtype } from '@automattic/api-core';
import {
	domainQuery,
	purchaseQuery,
	domainDiagnosticsQuery,
	domainMappingStatusQuery,
} from '@automattic/api-queries';
import { Breadcrumbs } from '@automattic/components/src/breadcrumbs';
import { formatCurrency } from '@automattic/number-formatters';
import { useQuery, useSuspenseQuery } from '@tanstack/react-query';
import { Link } from '@tanstack/react-router';
import { Button } from '@wordpress/components';
import { __, sprintf } from '@wordpress/i18n';
import { Badge, Stack } from '@wordpress/ui';
import { useMemo } from 'react';
import { useLocale } from '../../../../app/locale';
import { PerformanceTrackerStop } from '../../../../app/performance-tracking';
import { PageHeader } from '../../../../components/page-header';
import PageLayout from '../../../../components/page-layout';
import { TLDMaintenanceNotice } from '../../../../domains/components/maintenance-notice';
import IcannSuspensionNotice from '../../../../domains/contact-details/components/icann-suspension-notice';
import DangerZone from '../../../../domains/overview/components/danger-zone';
import DomainOverviewRegistration from '../../../../domains/overview/components/registration';
import DomainOverviewSettings from '../../../../domains/overview/components/settings';
import SiteAddressRedirectNotice from '../../../../domains/overview/components/site-address-redirect-notice';
import PendingPrimaryDomainNotice from '../../../../domains/primary-domain/components/pending-primary-domain-notice';
import PendingRegistrationNotice from '../../../../domains/registration/components/pending-registration-notice';
import { useRenewalNote } from '../../../../domains/renewal/components/domain-renewal-summary';
import RenewalPaymentMethodNotice from '../../../../domains/renewal/components/renewal-payment-method-notice';
import SslAutoProvisionNotice from '../../../../domains/security/components/ssl-auto-provision-notice';
import DomainOverviewSslStatus from '../../../../domains/security/components/ssl-status';
import PointToWpcomNotice from '../../../../domains/transfer/components/point-to-wpcom-notice';
import TransferredDomainDetails from '../../../../domains/transfer/components/transferred-domain-details';
import { formatDate } from '../../../../utils/datetime';
import { getDomainTypeLabel, isTldInMaintenance } from '../../../../utils/domain';
import { getRenewalUrlFromPurchase } from '../../../../utils/purchase';
import { domainRoute } from './route';

import './style.scss';

export default function DomainOverviewScreen() {
	const locale = useLocale();
	const { domainName } = domainRoute.useParams();
	const { data: domain } = useSuspenseQuery( domainQuery( domainName ) );

	const { data: purchase } = useQuery( {
		...purchaseQuery( parseInt( domain.subscription_id ?? '0', 10 ) ),
		enabled: !! domain.subscription_id,
	} );
	const renewalNote = useRenewalNote( domain, purchase );

	const { data: domainMappingStatus } = useQuery( {
		...domainMappingStatusQuery( domain.domain ),
		enabled: domain.subtype.id === DomainSubtype.DOMAIN_CONNECTION,
	} );

	const { data: diagnosticsData } = useQuery( {
		...domainDiagnosticsQuery( domain.domain ),
		enabled: domain.is_mapped_to_atomic_site && domain.primary_domain,
	} );

	const wrappableDomainName = useMemo( () => {
		const [ domainName, ...tlds ] = domain.domain.split( '.' );
		const tld = tlds.join( '.' );

		return (
			<span className="domain-overview-title">
				{ domainName }
				<span className="domain-overview-title-tld">.{ tld }</span>
			</span>
		);
	}, [ domain.domain ] );

	const formattedRegistrationDate = formatDate( new Date( domain.registration_date ), locale, {
		dateStyle: 'long',
	} );

	const getRegistrationNote = () => {
		switch ( domain.subtype.id ) {
			case DomainSubtype.DOMAIN_CONNECTION:
				// translators: %(date)s: the date the domain was connected.
				return sprintf( __( 'Connected on %(date)s' ), { date: formattedRegistrationDate } );
			case DomainSubtype.DOMAIN_REGISTRATION:
				// translators: %(date)s: the date the domain was registered.
				return sprintf( __( 'Registered on %(date)s' ), { date: formattedRegistrationDate } );
			default:
				return null;
		}
	};

	return (
		<>
			<PageLayout
				size="small"
				header={
					<PageHeader
						prefix={
							<Breadcrumbs
								items={ [
									{ label: __( 'Domains' ), href: '/domains' },
									{ label: domain.domain, href: '' },
								] }
								renderItemLink={ ( { href, label, ...rest } ) => <Link to={ href } { ...rest } /> }
							/>
						}
						title={ wrappableDomainName }
						description={
							<Stack gap="sm" align="center" justify="flex-start" wrap="wrap">
								{ domain.subtype.id !== DomainSubtype.DOMAIN_REGISTRATION && (
									<Badge>{ getDomainTypeLabel( domain ) }</Badge>
								) }
								<DomainOverviewSslStatus domain={ domain } />
								<span>
									{ [ getRegistrationNote(), renewalNote ].filter( Boolean ).join( ' · ' ) }
								</span>
							</Stack>
						}
						actions={
							( purchase?.can_explicit_renew || purchase?.is_renewable ) &&
							domain.current_user_is_owner && (
								<Button
									variant="primary"
									__next40pxDefaultSize
									disabled={ isTldInMaintenance( domain ) }
									href={ getRenewalUrlFromPurchase( purchase ) }
								>
									{
										// translators: price is the price of the domain renewal.
										sprintf( __( 'Renew now for %(price)s' ), {
											price: formatCurrency( purchase.price_integer, purchase.currency_code, {
												isSmallestUnit: true,
												stripZeros: true,
											} ),
										} )
									}
								</Button>
							)
						}
					/>
				}
				notices={
					isTldInMaintenance( domain ) && <TLDMaintenanceNotice showGoBackLink={ false } />
				}
			>
				{ domain.is_pending_icann_verification && <IcannSuspensionNotice domain={ domain } /> }
				<PendingRegistrationNotice domain={ domain } />
				<RenewalPaymentMethodNotice domain={ domain } purchase={ purchase } />
				<PointToWpcomNotice domain={ domain } isDisabled={ isTldInMaintenance( domain ) } />
				<SslAutoProvisionNotice key={ domain.domain } domain={ domain } />
				{ domain.subtype.id === DomainSubtype.DOMAIN_TRANSFER && (
					<TransferredDomainDetails domain={ domain } />
				) }
				<PendingPrimaryDomainNotice domainName={ domain.domain } />
				<SiteAddressRedirectNotice domain={ domain } isDisabled={ isTldInMaintenance( domain ) } />
				{ domain.subtype.id !== DomainSubtype.DOMAIN_TRANSFER && (
					<>
						<DomainOverviewRegistration
							domain={ domain }
							purchase={ purchase }
							isDisabled={ isTldInMaintenance( domain ) }
						/>
						<DomainOverviewSettings
							isDisabled={ isTldInMaintenance( domain ) }
							domain={ domain }
							domainDiagnostics={ diagnosticsData }
							domainMappingStatus={ domainMappingStatus }
						/>
					</>
				) }
				<DangerZone isDisabled={ isTldInMaintenance( domain ) } />
			</PageLayout>
			<PerformanceTrackerStop />
		</>
	);
}
