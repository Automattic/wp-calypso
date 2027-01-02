import { useViewportMatch } from '@wordpress/compose';
import { __ } from '@wordpress/i18n';
import { Stack } from '@wordpress/ui';
import Grid from '../../../../components/grid';
import { getLeadMatchingContactAnnouncement } from '../../utils';
import NewsCard from '../agency-news';
import { PendingTierCard, RejectedTierCard } from '../application-status-cards';
import { SingleEventCard } from '../event-card';
import GrowthCard from '../growth-card';
import HelpfulLinksCard from '../helpful-links-card';
import MatchingProfileCard from '../matching-profile-card';
import PaymentGatewaysRevenueCard from '../payment-gateways-revenue-card';
import ReferralEarningsCard from '../referral-earnings-card';
import TierOverviewCard from '../tier-overview-card';
import WooPaymentsRevenueCard from '../woopayments-revenue-card';
import type { AgencyTierType, RecordTracksEvent } from '../../../tiers/types';
import type { HelpfulLink } from '../helpful-links-card';
import type { AgencyApprovalStatus, AgencyPartnerManager } from '@automattic/api-core';

// The WooPayments routes gate on the referrals capability too (see
// a8c-for-agencies/lib/permission.ts), so one capability locks both earning cards.
const REFERRALS_CAPABILITY = 'a4a_read_referrals';

// Two columns only when each gets at least this much room. Sized on the grid's own
// width rather than the viewport, because the sidebar takes part of the window.
const MIN_COLUMN_WIDTH = '338px';

export interface AgencyOverviewLinks {
	tiers: string;
	sites: string;
	referrals: string;
	woopayments: string;
	/** The page for WooPayments and Stripe together, in apps that have one. */
	paymentGateways?: string;
	marketplace: string;
	partnerDirectory: string;
	leadMatching: string;
	/** A URL, or a callback that opens contact support in-app. */
	contactSupport: string | ( () => void );
	helpful: HelpfulLink[];
}

export interface AgencyOverviewContentProps {
	agencyId: number;
	tierId?: AgencyTierType;
	influencedRevenue: number;
	/** Agencies predating the field report an empty string and are treated as approved. */
	approvalStatus?: AgencyApprovalStatus | '';
	/** The current user's agency capabilities; the earning cards lock without referrals access. */
	capabilities?: string[];
	/** Whether the agency already has an approved Partner Directory listing. */
	hasPartnerDirectoryListing?: boolean;
	showMatchingProfileCard?: boolean;
	matchingProfileAnswered?: number;
	showContactOptionsAnnouncement?: boolean;
	links: AgencyOverviewLinks;
	shouldUseRouterLink?: boolean;
	onScheduleCall?: () => void;
	isSchedulingCall?: boolean;
	partnerManager?: AgencyPartnerManager | null;
	onRelaunchTour?: () => void;
	/** What the Pending card's tour button says. */
	tourLabel?: string;
	/** The welcome band is showing and already says what the Pending card would. */
	hidesPendingCard?: boolean;
	recordTracksEvent?: RecordTracksEvent;
	/** Maps a News and updates CTA's dashboard path to this app's page. */
	getNewsCtaUrl?: ( url: string ) => string;
}

/**
 * Shared body of the agency Overview screen. The dashboard and
 * a8c-for-agencies both render it, each injecting its own data,
 * links, and analytics client.
 */
export default function AgencyOverviewContent( {
	agencyId,
	tierId,
	influencedRevenue,
	approvalStatus,
	capabilities,
	hasPartnerDirectoryListing,
	showMatchingProfileCard = false,
	matchingProfileAnswered = 0,
	showContactOptionsAnnouncement = false,
	links,
	shouldUseRouterLink,
	onScheduleCall,
	isSchedulingCall,
	partnerManager,
	onRelaunchTour,
	tourLabel,
	hidesPendingCard,
	recordTracksEvent,
	getNewsCtaUrl,
}: AgencyOverviewContentProps ) {
	const isSmallViewport = useViewportMatch( 'medium', '<' );
	const gap = isSmallViewport ? 'lg' : 'xl';
	const isPending = approvalStatus === 'pending';
	const isRejected = approvalStatus === 'rejected';
	const canAccessEarnings = ! capabilities || capabilities.includes( REFERRALS_CAPABILITY );
	// A rejection is already spelled out by the tier card, so only pending accounts get the note.
	const isLocked = isPending || isRejected || ! canAccessEarnings;
	const lockedNote = isPending ? __( 'Unlocks when your account is approved' ) : undefined;

	return (
		<Grid
			templateColumns={ `repeat( auto-fit, minmax( min( 100%, ${ MIN_COLUMN_WIDTH } ), 1fr ) )` }
			gap={ isSmallViewport ? 'lg' : 'xl' }
		>
			<Stack direction="column" gap={ gap } justify="flex-start">
				{ isRejected && (
					<RejectedTierCard
						contactSupport={ links.contactSupport }
						recordTracksEvent={ recordTracksEvent }
					/>
				) }
				{ isPending && ! hidesPendingCard && (
					<PendingTierCard
						onRelaunchTour={ onRelaunchTour }
						tourLabel={ tourLabel }
						recordTracksEvent={ recordTracksEvent }
					/>
				) }
				{ ! isRejected && ! isPending && (
					<TierOverviewCard
						tierId={ tierId }
						influencedRevenue={ influencedRevenue }
						tiersHref={ links.tiers }
						shouldUseRouterLink={ shouldUseRouterLink }
						onScheduleCall={ onScheduleCall }
						isSchedulingCall={ isSchedulingCall }
						partnerManager={ partnerManager }
						recordTracksEvent={ recordTracksEvent }
					/>
				) }
				{ showMatchingProfileCard && (
					<MatchingProfileCard
						href={ links.leadMatching }
						answered={ matchingProfileAnswered }
						agencyId={ agencyId }
						recordTracksEvent={ recordTracksEvent }
					/>
				) }
				{ showContactOptionsAnnouncement && links.leadMatching && (
					<SingleEventCard
						event={ getLeadMatchingContactAnnouncement( links.leadMatching ) }
						shouldUseRouterLink={ shouldUseRouterLink ?? true }
						recordTracksEvent={ recordTracksEvent }
					/>
				) }
				{ ! isRejected && (
					<GrowthCard
						isPending={ isPending }
						capabilities={ capabilities }
						hasPartnerDirectoryListing={ hasPartnerDirectoryListing }
						tierId={ tierId }
						links={ links }
						shouldUseRouterLink={ shouldUseRouterLink }
						recordTracksEvent={ recordTracksEvent }
					/>
				) }
				<ReferralEarningsCard
					agencyId={ agencyId }
					locked={ isLocked }
					lockedNote={ lockedNote }
					referralsHref={ links.referrals }
					shouldUseRouterLink={ shouldUseRouterLink }
					recordTracksEvent={ recordTracksEvent }
				/>
				{ links.paymentGateways ? (
					<PaymentGatewaysRevenueCard
						agencyId={ agencyId }
						locked={ isLocked }
						lockedNote={ lockedNote }
						href={ links.paymentGateways }
						shouldUseRouterLink={ shouldUseRouterLink }
						recordTracksEvent={ recordTracksEvent }
					/>
				) : (
					<WooPaymentsRevenueCard
						agencyId={ agencyId }
						locked={ isLocked }
						lockedNote={ lockedNote }
						woopaymentsHref={ links.woopayments }
						shouldUseRouterLink={ shouldUseRouterLink }
						recordTracksEvent={ recordTracksEvent }
					/>
				) }
			</Stack>
			<Stack direction="column" gap={ gap } justify="flex-start">
				<NewsCard
					agencyId={ agencyId }
					shouldUseRouterLink={ shouldUseRouterLink }
					recordTracksEvent={ recordTracksEvent }
					getCtaUrl={ getNewsCtaUrl }
				/>
				<HelpfulLinksCard
					links={ links.helpful }
					recordTracksEvent={ recordTracksEvent }
					shouldUseRouterLink={ shouldUseRouterLink }
				/>
			</Stack>
		</Grid>
	);
}
