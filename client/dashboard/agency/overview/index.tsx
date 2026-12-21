import { activeAgencyQuery, agencyLeadMatchingQuery } from '@automattic/api-queries';
import { isEnabled } from '@automattic/calypso-config';
import { useQuery } from '@tanstack/react-query';
import { Button } from '@wordpress/components';
import { __ } from '@wordpress/i18n';
import { useAnalytics } from '../../app/analytics';
import { useLocale } from '../../app/locale';
import FlashMessage from '../../components/flash-message';
import { PageHeader } from '../../components/page-header';
import PageLayout from '../../components/page-layout';
import { AgencyNotices } from '../components/agency-notices';
import PaymentRiskNotice, { hasPaymentRiskNotice } from '../components/payment-risk-notice';
import PressableUsageLimitNotice, {
	usePressableUsageLimit,
} from '../components/pressable-usage-limit-notice';
import MissingPaymentSettingsNotice, {
	useMissingPaymentSettings,
} from '../earn/missing-payment-settings-notice';
import { useHasCommissionActivity } from '../earn/use-has-commission-activity';
import { getMarketplaceReferHostingRoute } from '../marketplace/paths';
import { useOnboardingTour } from '../onboarding-tour';
import WelcomeBand, { useWelcomeBandVisibility } from '../onboarding-tour/welcome-band';
import { REQUIRED_LEAD_MATCHING_FIELDS } from '../partner-directory/lead-matching/form-data';
import {
	PARTNER_DIRECTORY_LEAD_MATCHING_PREFERENCES_ROUTE,
	PARTNER_DIRECTORY_ROUTE,
} from '../partner-directory/paths';
import { getAgencyLogoUrl } from '../signup-answers';
import { useContactSupport } from '../support/use-contact-support';
import { isProPartnerOrHigher, isVipProPartnerOrHigher } from '../tiers/get-current-agency-tier';
import { useScheduleCall } from '../tiers/use-schedule-call';
import { PROGRAM_INCENTIVES_URL } from './constants';
import HomeV2 from './home-v2';
import { getAnsweredMatchingProfileCount } from './matching-profile-visibility';
import AgencyOverviewContent from './overview-content';
import AgencyOverviewHeader from './overview-header';
import type { AgencyOverviewLinks } from './overview-content';

export default function AgencyOverview() {
	const { data: agency } = useQuery( activeAgencyQuery() );
	const { recordTracksEvent } = useAnalytics();
	const { openContactForm } = useContactSupport();
	const locale = useLocale();
	const isHomeV2 = isEnabled( 'a4a-home-v2' );
	const agencyId = agency?.id ?? 0;
	const approvalStatus = agency?.approval_status;
	const isPending = approvalStatus === 'pending';
	const { isVisible: isWelcomeBandVisible, isLoading: isWelcomeBandLoading } =
		useWelcomeBandVisibility( approvalStatus, agency?.tier?.id, agency?.created_at );
	const { openTour } = useOnboardingTour();
	const directories = agency?.profile?.partner_directory_application?.directories ?? [];
	const hasPartnerDirectoryListing = directories.some( ( { status } ) => status === 'approved' );
	const isDirectoryProfileInReview =
		! hasPartnerDirectoryListing && directories.some( ( { status } ) => status === 'pending' );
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

	const showMatchingProfileCard =
		canAccessLeadMatching &&
		agency.profile?.listing_details?.is_available === true &&
		answeredRequiredFieldCount !== undefined &&
		answeredRequiredFieldCount < REQUIRED_LEAD_MATCHING_FIELDS.length;
	const showContactOptionsAnnouncement =
		canAccessLeadMatching &&
		answeredRequiredFieldCount === REQUIRED_LEAD_MATCHING_FIELDS.length &&
		( ! contact?.phone?.trim() || ! contact?.booking_link?.trim() );
	const links: AgencyOverviewLinks = {
		tiers: '/tiers',
		sites: '/sites',
		referrals: '/referrals',
		woopayments: '/woopayments',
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
	};

	return (
		<PageLayout
			header={
				<AgencyOverviewHeader
					name={ agency.name }
					url={ agency.url }
					logoUrl={
						isHomeV2
							? getAgencyLogoUrl( agency.url, agency.profile?.company_details?.logo_url )
							: undefined
					}
					createdAt={ agency.created_at }
					locale={ locale }
					actions={
						isHomeV2 && (
							<Button variant="secondary" size="compact" onClick={ () => openContactForm() }>
								{ __( 'Contact us' ) }
							</Button>
						)
					}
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
						// Home v2 shows this in its earnings card instead.
						...( isHomeV2
							? []
							: [
									{
										id: 'missing-payment-settings',
										...missingPaymentSettings,
										notice: <MissingPaymentSettingsNotice hasCommissionActivity={ hasActivity } />,
									},
								] ),
					] }
				/>
			}
		>
			<FlashMessage
				id="route-not-allowed"
				type="error"
				message={ __( 'You don’t have permission to view the requested page.' ) }
			/>
			{ isHomeV2 ? (
				<HomeV2
					agencyId={ agencyId }
					tierId={ agency.tier?.id }
					influencedRevenue={ agency.influenced_revenue ?? 0 }
					influencedRevenueSources={ agency.influenced_revenue_by_source }
					commissionHistory={ agency.commission_history }
					approvalStatus={ approvalStatus }
					capabilities={ agency.user?.capabilities }
					hasPartnerDirectoryListing={ hasPartnerDirectoryListing }
					isDirectoryProfileInReview={ isDirectoryProfileInReview }
					showMatchingProfileCard={ showMatchingProfileCard }
					showContactOptionsAnnouncement={ showContactOptionsAnnouncement }
					matchingProfileAnswered={ answeredRequiredFieldCount }
					links={ {
						...links,
						library: '/library',
						migrations: '/migrations',
					} }
					hasCommissionActivity={ hasActivity }
					isLoadingActivity={ isLoadingActivity }
					onScheduleCall={ scheduleCall }
					isSchedulingCall={ isSchedulingCall }
					partnerManager={ agency.partner_manager }
					createdAt={ agency.created_at }
					needsPayoutDetails={ missingPaymentSettings.isEligible }
					recordTracksEvent={ recordTracksEvent }
				/>
			) : (
				<>
					{ isWelcomeBandVisible && (
						<WelcomeBand
							isPending={ isPending }
							referralsHref="/referrals"
							wooPaymentsHref="/woopayments"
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
						showMatchingProfileCard={ showMatchingProfileCard }
						showContactOptionsAnnouncement={ showContactOptionsAnnouncement }
						matchingProfileAnswered={ answeredRequiredFieldCount }
						links={ links }
						onScheduleCall={ scheduleCall }
						isSchedulingCall={ isSchedulingCall }
						onRelaunchTour={ openTour }
						tourLabel={ __( 'Take the full tour' ) }
						hidesPendingCard={ isWelcomeBandVisible || isWelcomeBandLoading }
						partnerManager={ agency.partner_manager }
						recordTracksEvent={ recordTracksEvent }
					/>
				</>
			) }
		</PageLayout>
	);
}
