import { activeAgencyQuery, agencyLeadMatchingQuery } from '@automattic/api-queries';
import { useQuery } from '@tanstack/react-query';
import { __ } from '@wordpress/i18n';
import { AgencyNotices } from '../../../agency/components/agency-notices';
import PaymentRiskNotice, {
	hasPaymentRiskNotice,
} from '../../../agency/components/payment-risk-notice';
import { useContactSupport } from '../../../agency/hooks/use-contact-support';
import { REQUIRED_LEAD_MATCHING_FIELDS } from '../../../agency/lead-matching/utils/form-data';
import { getAnsweredMatchingProfileCount } from '../../../agency/lead-matching/utils/matching-profile-visibility';
import { useOnboardingTour } from '../../../agency/onboarding-tour/components/onboarding-tour';
import WelcomeBand, {
	useWelcomeBandVisibility,
} from '../../../agency/onboarding-tour/components/welcome-band';
import AgencyOverviewContent from '../../../agency/overview/components/overview-content';
import AgencyOverviewHeader from '../../../agency/overview/components/overview-header';
import { PROGRAM_INCENTIVES_URL } from '../../../agency/overview/constants';
import {
	PARTNER_DIRECTORY_LEAD_MATCHING_PREFERENCES_ROUTE,
	PARTNER_DIRECTORY_ROUTE,
} from '../../../agency/partner-directory/paths';
import MissingPaymentSettingsNotice, {
	useMissingPaymentSettings,
} from '../../../agency/payouts/components/missing-payment-settings-notice';
import PressableUsageLimitNotice, {
	usePressableUsageLimit,
} from '../../../agency/pressable/components/pressable-usage-limit-notice';
import { useHasCommissionActivity } from '../../../agency/referrals/hooks/use-has-commission-activity';
import { useScheduleCall } from '../../../agency/tiers/hooks/use-schedule-call';
import { isProPartnerOrHigher, isVipProPartnerOrHigher } from '../../../agency/tiers/utils';
import { getMarketplaceReferHostingRoute } from '../../../agency/utils/marketplace-paths';
import { useAnalytics } from '../../../app/analytics';
import { useLocale } from '../../../app/locale';
import FlashMessage from '../../../components/flash-message';
import { PageHeader } from '../../../components/page-header';
import PageLayout from '../../../components/page-layout';

export default function OverviewScreen() {
	const { data: agency } = useQuery( activeAgencyQuery() );
	const { recordTracksEvent } = useAnalytics();
	const { openContactForm } = useContactSupport();
	const locale = useLocale();
	const agencyId = agency?.id ?? 0;
	const approvalStatus = agency?.approval_status;
	const isPending = approvalStatus === 'pending';
	const { isVisible: isWelcomeBandVisible, isLoading: isWelcomeBandLoading } =
		useWelcomeBandVisibility( approvalStatus, agency?.tier?.id, agency?.created_at );
	const { openTour } = useOnboardingTour();
	const hasPartnerDirectoryListing =
		!! agency?.profile?.partner_directory_application?.directories.some(
			( { status } ) => status === 'approved'
		);
	const canAccessLeadMatching =
		isProPartnerOrHigher( agency?.tier?.id ) &&
		!! agencyId &&
		!! agency?.partner_directory?.allowed &&
		!! agency?.user?.capabilities?.includes( 'a4a_read_partner_directory' ) &&
		hasPartnerDirectoryListing;
	const { data: leadMatching, isSuccess: isLeadMatchingSuccess } = useQuery( {
		...agencyLeadMatchingQuery( agencyId ),
		enabled: canAccessLeadMatching,
	} );
	const answeredRequiredFieldCount = isLeadMatchingSuccess
		? getAnsweredMatchingProfileCount( agencyId, leadMatching )
		: undefined;
	const contact = leadMatching?.lead_matching_profile?.contact;
	const { scheduleCall, isLoading: isSchedulingCall } = useScheduleCall( agency?.id );
	const { hasActivity, isLoading: isLoadingActivity } = useHasCommissionActivity( agencyId );
	const pressableUsageLimit = usePressableUsageLimit( agency );
	const missingPaymentSettings = useMissingPaymentSettings( {
		hasCommissionActivity: hasActivity,
		isLoadingActivity,
	} );

	if ( ! agency ) {
		return <PageLayout header={ <PageHeader title={ __( 'Overview' ) } /> } />;
	}

	return (
		<PageLayout
			header={
				<AgencyOverviewHeader
					name={ agency.name }
					url={ agency.url }
					createdAt={ agency.created_at }
					locale={ locale }
				/>
			}
			notices={
				<AgencyNotices
					candidates={ [
						{
							id: 'payment-risk',
							isUrgent: true,
							isEligible: hasPaymentRiskNotice( agency ),
							notice: <PaymentRiskNotice agency={ agency } source="overview" />,
						},
						{
							id: 'pressable-usage-limit',
							...pressableUsageLimit,
							notice: <PressableUsageLimitNotice agency={ agency } />,
						},
						{
							id: 'missing-payment-settings',
							...missingPaymentSettings,
							notice: <MissingPaymentSettingsNotice hasCommissionActivity={ hasActivity } />,
						},
					] }
				/>
			}
		>
			<FlashMessage
				id="route-not-allowed"
				type="error"
				message={ __( 'You don’t have permission to view the requested page.' ) }
			/>
			{ isWelcomeBandVisible && (
				<WelcomeBand
					isPending={ isPending }
					referralsHref="/referrals"
					paymentGatewaysHref="/payment-gateways"
					onScheduleCall={ scheduleCall }
					isSchedulingCall={ isSchedulingCall }
					onTakeTour={ openTour }
					recordTracksEvent={ recordTracksEvent }
				/>
			) }
			<AgencyOverviewContent
				agencyId={ agencyId }
				tierId={ agency.tier?.id }
				influencedRevenue={ agency.influenced_revenue ?? 0 }
				approvalStatus={ approvalStatus }
				capabilities={ agency.user?.capabilities }
				hasPartnerDirectoryListing={ hasPartnerDirectoryListing }
				showMatchingProfileCard={
					canAccessLeadMatching &&
					agency.profile?.listing_details?.is_available === true &&
					answeredRequiredFieldCount !== undefined &&
					answeredRequiredFieldCount < REQUIRED_LEAD_MATCHING_FIELDS.length
				}
				showContactOptionsAnnouncement={
					canAccessLeadMatching &&
					answeredRequiredFieldCount === REQUIRED_LEAD_MATCHING_FIELDS.length &&
					( ! contact?.phone?.trim() || ! contact?.booking_link?.trim() )
				}
				matchingProfileAnswered={ answeredRequiredFieldCount }
				links={ {
					tiers: '/tiers',
					sites: '/sites',
					referrals: '/referrals',
					woopayments: '/payment-gateways',
					paymentGateways: '/payment-gateways',
					marketplace: '/marketplace',
					partnerDirectory: PARTNER_DIRECTORY_ROUTE,
					leadMatching: PARTNER_DIRECTORY_LEAD_MATCHING_PREFERENCES_ROUTE,
					contactSupport: () => openContactForm(),
					helpful: [
						{
							id: 'contact-support',
							label: __( 'Contact sales & support' ),
							onClick: () => openContactForm(),
						},
						...( isVipProPartnerOrHigher( agency.tier?.id )
							? [
									{
										id: 'refer-enterprise-hosting',
										label: __( 'Refer your client to VIP hosting' ),
										href: getMarketplaceReferHostingRoute( 'enterprise' ),
									},
								]
							: [] ),
						{
							id: 'relaunch-welcome-tour',
							label: __( 'Take the full tour' ),
							onClick: openTour,
						},
						{
							id: 'program-incentives',
							label: __( 'Program incentive details' ),
							href: PROGRAM_INCENTIVES_URL,
							isExternal: true,
						},
					],
				} }
				onScheduleCall={ scheduleCall }
				isSchedulingCall={ isSchedulingCall }
				onRelaunchTour={ openTour }
				tourLabel={ __( 'Take the full tour' ) }
				hidesPendingCard={ isWelcomeBandVisible || isWelcomeBandLoading }
				partnerManager={ agency.partner_manager }
				recordTracksEvent={ recordTracksEvent }
			/>
		</PageLayout>
	);
}
