import {
	DomainConnectionSetupMode,
	type Domain,
	type DomainMappingStatus,
} from '@automattic/api-core';
import { __ } from '@wordpress/i18n';
import { domainConnectionSetupRoute } from '../../../../app-dotcom/routes/domains/domain/domain-connection-setup/route';
import RouterLinkSummaryButton from '../../../../components/router-link-summary-button';
import { isMappingVerificationSuccess } from '../../utils/mapping-verification';
import type { SummaryButtonBadgeProps } from '@automattic/components/src/summary-button/types';

export default function DomainConnectionSetupSummary( {
	domain,
	domainMappingStatus,
	onClick,
}: {
	domain: Domain;
	domainMappingStatus?: DomainMappingStatus;
	onClick?: () => void;
} ) {
	const badges: SummaryButtonBadgeProps[] = [];
	const isConnected =
		domainMappingStatus &&
		isMappingVerificationSuccess( domainMappingStatus.mode ?? null, domainMappingStatus );

	if ( isConnected ) {
		badges.push( { text: __( 'Connected' ), intent: 'stable' } );
	} else if ( domainMappingStatus?.mode === DomainConnectionSetupMode.ADVANCED ) {
		badges.push( { text: __( 'Verifying DNS' ), intent: 'low' } );
	} else if ( domainMappingStatus?.mode === DomainConnectionSetupMode.SUGGESTED ) {
		badges.push( { text: __( 'Verifying name servers' ), intent: 'low' } );
	}

	return (
		<RouterLinkSummaryButton
			to={ domainConnectionSetupRoute.fullPath }
			params={ { domainName: domain.domain } }
			title={ __( 'Domain connection setup' ) }
			density={ 'medium' as const }
			badges={ badges }
			onClick={ onClick }
		/>
	);
}
