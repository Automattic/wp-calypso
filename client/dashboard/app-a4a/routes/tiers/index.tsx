import { activeAgencyQuery } from '@automattic/api-queries';
import { useQuery } from '@tanstack/react-query';
import { __ } from '@wordpress/i18n';
import CertificationTierPageCard from '../../../agency/certification/components/tier-page-card';
import { useContactSupport } from '../../../agency/hooks/use-contact-support';
import { PARTNER_DIRECTORY_ROUTE } from '../../../agency/partner-directory/paths';
import { NEW_REPORT_ACTION } from '../../../agency/prospect-reports/constants';
import { useProspectReportsBenefit } from '../../../agency/prospect-reports/hooks/use-prospect-reports-benefit';
import DownloadBadges from '../../../agency/tiers/components/download-badges';
import InfluencedRevenue from '../../../agency/tiers/components/influenced-revenue';
import TierBenefits from '../../../agency/tiers/components/tier-benefits';
import TierCards from '../../../agency/tiers/components/tier-cards';
import { useScheduleCall } from '../../../agency/tiers/hooks/use-schedule-call';
import { useAnalytics } from '../../../app/analytics';
import { Card, CardBody } from '../../../components/card';
import Divider from '../../../components/divider';
import { PageHeader } from '../../../components/page-header';
import PageLayout from '../../../components/page-layout';
import { hasAnyCapability } from '../route';
import type { TierBenefitLinks } from '../../../agency/tiers/types';

const BENEFIT_LINKS: TierBenefitLinks = {
	'manage-sites': '/sites',
	'manage-purchases': '/purchases',
	'make-client-referral': '/referrals',
	'add-woopayments-to-store': '/payment-gateways',
	'manage-profile': PARTNER_DIRECTORY_ROUTE,
};

const BENEFIT_LINKS_WITH_AMPLIFY: TierBenefitLinks = {
	...BENEFIT_LINKS,
	'generate-prospect-report': `/prospect-reports?action=${ NEW_REPORT_ACTION }`,
};

const BENEFIT_LINKS_WITH_AMPLIFY_REPORTS: TierBenefitLinks = {
	...BENEFIT_LINKS_WITH_AMPLIFY,
	'view-prospect-reports': '/prospect-reports',
};

function getBenefitLinks( hasProspectReports: boolean, hasReports: boolean ) {
	if ( ! hasProspectReports ) {
		return BENEFIT_LINKS;
	}
	return hasReports ? BENEFIT_LINKS_WITH_AMPLIFY_REPORTS : BENEFIT_LINKS_WITH_AMPLIFY;
}

export default function TiersScreen() {
	const { data: agency } = useQuery( activeAgencyQuery() );
	const { recordTracksEvent } = useAnalytics();
	const { openContactForm } = useContactSupport();
	const { scheduleCall, isLoading: isSchedulingCall } = useScheduleCall( agency?.id );
	const hasProspectReports = hasAnyCapability(
		agency?.user?.capabilities ?? [],
		'a4a_read_amplify'
	);
	const prospectReports = useProspectReportsBenefit( {
		agencyId: agency?.id,
		allowed: hasProspectReports,
	} );

	if ( ! agency ) {
		return <PageLayout header={ <PageHeader title={ __( 'Agency tier' ) } /> } />;
	}

	const currentAgencyTierId = agency.tier?.id;
	const tierStatus = agency.tier?.status;
	const totalInfluencedRevenue = agency.influenced_revenue ?? 0;
	const partnerDirectories = agency.partner_directory?.directories ?? [];

	const handleScheduleCall = () => {
		recordTracksEvent( 'calypso_a4a_agency_tier_benefits_schedule_call_click', {
			agency_tier: currentAgencyTierId,
		} );
		scheduleCall();
	};

	return (
		<PageLayout header={ <PageHeader title={ __( 'Agency tier' ) } /> }>
			<Card>
				<CardBody>
					<InfluencedRevenue
						currentAgencyTierId={ currentAgencyTierId }
						totalInfluencedRevenue={ totalInfluencedRevenue }
						recordTracksEvent={ recordTracksEvent }
					/>
				</CardBody>
			</Card>
			<TierCards
				currentAgencyTierId={ currentAgencyTierId }
				tierStatus={ tierStatus }
				recordTracksEvent={ recordTracksEvent }
			/>
			<Divider style={ { color: 'var(--color-gray-100)' } } />
			<CertificationTierPageCard recordTracksEvent={ recordTracksEvent } />
			<TierBenefits
				currentAgencyTierId={ currentAgencyTierId }
				recordTracksEvent={ recordTracksEvent }
				onScheduleCall={ handleScheduleCall }
				isSchedulingCall={ isSchedulingCall }
				onContactSupport={ () => openContactForm() }
				links={ getBenefitLinks( hasProspectReports, prospectReports.hasReports ) }
				prospectReports={ prospectReports }
				renderDownloadBadges={ ( buttonProps ) => (
					<DownloadBadges
						directories={ partnerDirectories }
						currentAgencyTierId={ currentAgencyTierId }
						recordTracksEvent={ recordTracksEvent }
						buttonProps={ buttonProps }
					/>
				) }
			/>
		</PageLayout>
	);
}
