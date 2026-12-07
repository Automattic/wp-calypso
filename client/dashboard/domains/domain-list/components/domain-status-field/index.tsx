import { DomainStatus, DomainStatusCta } from '@automattic/api-core';
import {
	__experimentalHStack as HStack,
	__experimentalVStack as VStack,
} from '@wordpress/components';
import { __ } from '@wordpress/i18n';
import { Icon, info } from '@wordpress/icons';
import {
	domainOverviewRoute,
	domainConnectionSetupRoute,
	domainTransferSetupRoute,
} from '../../../../app/router/domains';
import { purchaseSettingsRoute } from '../../../../app/router/me';
import { Infotip } from '../../../../components/infotip';
import RouterLink from '../../../../components/router-link';
import { Text } from '../../../../components/text';
import { useDomainSslDetails } from '../../hooks/use-domain-ssl-details';
import { useIsDomainActivating } from '../../hooks/use-is-domain-activating';
import type { DomainSummary } from '@automattic/api-core';

const getCtaLink = ( domain: DomainSummary ) => {
	switch ( domain.domain_status?.cta ) {
		case DomainStatusCta.VIEW_DOMAIN:
			return (
				<RouterLink to={ domainOverviewRoute.fullPath } params={ { domainName: domain.domain } }>
					{ __( 'Needs attention' ) }
				</RouterLink>
			);
		case DomainStatusCta.VIEW_PURCHASE:
			if ( domain.subscription_id === null ) {
				return null;
			}
			return (
				<RouterLink
					to={ purchaseSettingsRoute.fullPath }
					params={ { purchaseId: domain.subscription_id } }
				>
					{ __( 'Needs attention' ) }
				</RouterLink>
			);
		case DomainStatusCta.VIEW_DOMAIN_SETUP:
			return (
				<RouterLink
					to={ domainConnectionSetupRoute.fullPath }
					params={ { domainName: domain.domain } }
				>
					{ __( 'Setup connection' ) }
				</RouterLink>
			);
		case DomainStatusCta.VIEW_TRANSFER_SETUP:
			return (
				<RouterLink
					to={ domainTransferSetupRoute.fullPath }
					params={ { domainName: domain.domain } }
				>
					{ __( 'Setup transfer' ) }
				</RouterLink>
			);
		default:
			return null;
	}
};

export const DomainStatusField = ( {
	domain,
	value,
}: {
	domain: DomainSummary;
	value: string;
} ) => {
	const isActivating = useIsDomainActivating( domain );
	const { data: sslDetails } = useDomainSslDetails( domain );

	// The backend labels every registration "Activating" for its first 30 minutes,
	// even once the domain works.
	const label =
		domain.domain_status.id === DomainStatus.ACTIVE && sslDetails?.certificate_provisioned
			? __( 'Active' )
			: value;

	return (
		<VStack spacing={ 0 }>
			<HStack spacing={ 1 } justify="flex-start" expanded={ false }>
				<Text
					intent={ isActivating ? undefined : domain.domain_status.type }
					variant={ isActivating ? 'muted' : undefined }
				>
					{ isActivating ? __( 'Activating' ) : label }
				</Text>
				{ isActivating && (
					<Infotip
						title={ __( 'Activating' ) }
						description={ __( 'Can take up to 15 minutes' ) }
						aria-label={ __( 'Activating' ) }
					>
						<Icon icon={ info } />
					</Infotip>
				) }
			</HStack>
			{ ! isActivating && domain.domain_status?.cta && getCtaLink( domain ) }
		</VStack>
	);
};
