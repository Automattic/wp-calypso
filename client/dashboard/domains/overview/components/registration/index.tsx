import { DomainSubtype, type Domain, type Purchase } from '@automattic/api-core';
import { __experimentalVStack as VStack } from '@wordpress/components';
import { __ } from '@wordpress/i18n';
import { SummaryButtonList } from '../../../../components/summary-button-list';
import DomainContactDetailsSettingsSummary from '../../../contact-details/components/domain-contact-details-summary';
import { useTrackOverviewItem } from '../../hooks/use-track-overview-item';
import DomainRenewalSettingsSummary, { getRenewalDate } from '../domain-renewal-summary';
import { OverviewSectionHeader } from '../overview-section-header';

export default function DomainOverviewRegistration( {
	domain,
	purchase,
	isDisabled,
}: {
	domain: Domain;
	purchase?: Purchase;
	isDisabled?: boolean;
} ) {
	const trackItem = useTrackOverviewItem( domain );

	const purchaseId = domain.subscription_id;
	const showRenewal = !! purchaseId && !! getRenewalDate( domain );

	if ( domain.subtype.id === DomainSubtype.DOMAIN_CONNECTION ) {
		return null;
	}

	return (
		<VStack spacing={ 3 }>
			<OverviewSectionHeader title={ __( 'Registration' ) } />
			<SummaryButtonList>
				{ showRenewal ? (
					<DomainRenewalSettingsSummary
						domain={ domain }
						purchase={ purchase }
						purchaseId={ purchaseId }
						onClick={ () => trackItem( 'renew' ) }
					/>
				) : null }
				<DomainContactDetailsSettingsSummary
					domain={ domain }
					isDisabled={ isDisabled }
					onClick={ () => trackItem( 'contact-details' ) }
				/>
			</SummaryButtonList>
		</VStack>
	);
}
