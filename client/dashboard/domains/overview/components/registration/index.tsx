import { DomainSubtype, type Domain, type Purchase } from '@automattic/api-core';
import { __ } from '@wordpress/i18n';
import { Stack } from '@wordpress/ui';
import { SummaryButtonList } from '../../../../components/summary-button-list';
import DomainContactDetailsSettingsSummary from '../../../contact-details/components/domain-contact-details-summary';
import DomainRenewalSettingsSummary, {
	getRenewalDate,
} from '../../../renewal/components/domain-renewal-summary';
import { useTrackOverviewItem } from '../../hooks/use-track-overview-item';
import { DomainOverviewSectionHeader } from '../overview-section-header';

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
		<Stack direction="column" gap="md">
			<DomainOverviewSectionHeader title={ __( 'Registration' ) } />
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
		</Stack>
	);
}
