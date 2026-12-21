import { formatCurrency } from '@automattic/number-formatters';
import { __experimentalVStack as VStack } from '@wordpress/components';
import { useViewportMatch } from '@wordpress/compose';
import { __, sprintf } from '@wordpress/i18n';
import { usePrototypeOverrides } from '../../components/prototype-controls/use-prototype-overrides';
import { useOnboardingTour } from '../../onboarding-tour';
import { useSignupAnswers } from '../../signup-answers';
import { TARGET_INFLUENCED_REVENUE } from '../../tiers/constants';
import getCurrentAgencyTier, { isVipProPartnerOrHigher } from '../../tiers/get-current-agency-tier';
import { getNextTier } from '../../tiers/influenced-revenue';
import { TIER_OVERVIEW_CONTENT } from '../constants';
import { SingleEventCard } from '../event-card';
import { getLeadMatchingContactAnnouncement } from '../events';
import GrowthCard from '../growth-card';
import CallCard from './call-card';
import DirectoryCard from './directory-card';
import EarningsCard from './earnings-card';
import GrowCard from './grow-card';
import InfluencedRevenueCard from './influenced-revenue-card';
import LeadMatchingCard from './lead-matching-card';
import LibraryRow from './library-row';
import NewsRow from './news-row';
import PartnerManagerCard from './partner-manager-card';
import ReviewPlan from './review-plan';
import { SetupSection } from './setup-card';
import { AiCard, DirectoryProfileCard, TeamCard } from './setup-cards';
import SitesCard from './sites-card';
import StartEarningCard from './start-earning-card';
import { getCallCopy } from './tailoring';
import TierBar from './tier-bar';
import type { AgencyTierType, RecordTracksEvent } from '../../tiers/types';
import type { AgencyOverviewLinks } from '../overview-content';
import type { Agency, AgencyApprovalStatus, AgencyPartnerManager } from '@automattic/api-core';

import './style.scss';

const REFERRALS_CAPABILITY = 'a4a_read_referrals';
// The same capability the Team page checks before it offers invites.
const INVITE_USERS_CAPABILITY = 'a4a_edit_user_invites';
const AI_HREF = '/agency/ai';
const TEAM_HREF = '/agency/team';

const formatAmount = ( value: number ) => formatCurrency( value, 'USD', { stripZeros: true } );

/**
 * The free call once an agency is earning: planning the way to the next tier, with what the
 * 30 minutes cover. The held note is sample content, as on the free call before earnings.
 */
export function getEarningCall(
	tier: ReturnType< typeof getCurrentAgencyTier >,
	influencedRevenue: number
) {
	const next = tier ? getNextTier( tier ) : undefined;
	if ( ! next ) {
		return { title: __( 'Book your free call' ) };
	}
	// A tier's own influencedRevenue is what it takes to leave it; the next tier's entry point is this.
	const target = TARGET_INFLUENCED_REVENUE[ next.id ];
	return {
		title: sprintf(
			/* translators: %s is the name of a partner tier, like Agency Partner */
			__( 'Plan your way to %s' ),
			next.name
		),
		pitch: sprintf(
			/* translators: %s is an amount, like $1,200 */
			__(
				'Bring what you’ve sold so far to a free call. We’ll look at it with you and find the quickest way to %s.'
			),
			formatAmount( target )
		),
		agenda: [
			__( 'Which clients to refer first' ),
			__( 'Stores worth moving to WooPayments' ),
			sprintf(
				/* translators: %s is the name of a partner tier, like Agency Partner */
				__( 'What %s unlocks' ),
				next.name
			),
		],
		bookedNote: __(
			'Bring the clients you’ve referred and the stores you run. We’ll email you a reminder the day before.'
		),
		heldNote: {
			note: sprintf(
				/* translators: 1: an amount, like $565; 2: the name of a partner tier, like Agency Partner */
				__(
					'You’re %1$s from %2$s. Your client store already takes about $32,000 a year, so moving its extensions to referrals at renewal gets you most of the way.'
				),
				formatAmount( Math.max( 0, target - influencedRevenue ) ),
				next.name
			),
			agreed: [
				__( 'Refer Subscriptions and Bookings at renewal' ),
				__( 'Connect your second store before Jan 11' ),
			],
		},
	};
}

export interface HomeV2Props {
	agencyId: number;
	tierId?: AgencyTierType;
	influencedRevenue: number;
	/** This year's influenced revenue by source, when known (not sent by the API yet). */
	influencedRevenueSources?: Agency[ 'influenced_revenue_by_source' ];
	commissionHistory?: Agency[ 'commission_history' ];
	approvalStatus?: AgencyApprovalStatus | '';
	capabilities?: string[];
	hasPartnerDirectoryListing?: boolean;
	/** A directory profile was sent for review and isn't listed yet. */
	isDirectoryProfileInReview?: boolean;
	showMatchingProfileCard?: boolean;
	matchingProfileAnswered?: number;
	showContactOptionsAnnouncement?: boolean;
	links: AgencyOverviewLinks & { library: string; migrations: string };
	/** Any referral or WooPayments activity yet; until then approved agencies get “Get started”. */
	hasCommissionActivity?: boolean;
	/** Holds the stage list back until activity is known, so it doesn't swap after load. */
	isLoadingActivity?: boolean;
	onScheduleCall: () => void;
	isSchedulingCall?: boolean;
	partnerManager?: AgencyPartnerManager | null;
	/** Earnings can't be paid until payout details are added. */
	needsPayoutDetails?: boolean;
	/** When the agency signed up. */
	createdAt?: string;
	recordTracksEvent?: RecordTracksEvent;
}

/**
 * Home, layout B (Dec 2026 try, behind `a4a-home-v2`): a tier bar on top, then what to do
 * for the agency's stage, and news as a full row. Helpful links are folded in: support in
 * the header, the tour beside the setup cards, incentives in the tier bar, VIP hosting
 * beside the partner manager.
 */
export default function HomeV2( {
	agencyId,
	tierId,
	influencedRevenue,
	influencedRevenueSources,
	commissionHistory,
	approvalStatus,
	capabilities,
	hasPartnerDirectoryListing,
	isDirectoryProfileInReview,
	showMatchingProfileCard,
	matchingProfileAnswered = 0,
	showContactOptionsAnnouncement,
	links,
	hasCommissionActivity,
	isLoadingActivity,
	onScheduleCall,
	isSchedulingCall,
	partnerManager,
	createdAt,
	needsPayoutDetails,
	recordTracksEvent,
}: HomeV2Props ) {
	const isSmallViewport = useViewportMatch( 'medium', '<' );
	const isPending = approvalStatus === 'pending';
	const isRejected = approvalStatus === 'rejected';
	let stage: 'pending' | 'rejected' | 'approved' = 'approved';
	if ( isPending ) {
		stage = 'pending';
	} else if ( isRejected ) {
		stage = 'rejected';
	}
	const tier = getCurrentAgencyTier( tierId );
	// Below the top tier, the ways to grow are rows of the influenced revenue card.
	const hasNextTier = !! ( tier && getNextTier( tier ) );
	const can = ( capability: string ) => ! capabilities || capabilities.includes( capability );
	const canAccessEarnings = can( REFERRALS_CAPABILITY );
	const track = ( id: string ) =>
		recordTracksEvent?.( 'calypso_a4a_home_v2_action_click', { action_id: id, stage } );

	// Development only until the API says whether the free call is booked or held.
	const overrides = usePrototypeOverrides();
	const callState = overrides.call ?? 'none';

	const answers = useSignupAnswers();
	const { openTour } = useOnboardingTour();
	const callCopy = getCallCopy( answers );

	const hasPartnerManager = !! tier && TIER_OVERVIEW_CONTENT[ tier.id ]?.hasPartnerManager;

	const showEarnings = stage === 'approved' && hasCommissionActivity && canAccessEarnings;
	// The free call is for new agencies; partner managers take over from Pro.
	const showCall = ( tier?.level ?? 0 ) === 0 && ! hasPartnerManager;

	// Development only: the prototype controls can show lead matching with sample leads.
	const isGettingLeads = overrides.leads === 'getting';
	const leadMatchingCard = (
		<LeadMatchingCard
			href={ links.leadMatching }
			answered={ matchingProfileAnswered }
			isGettingLeads={ isGettingLeads }
			agencyId={ agencyId }
			recordTracksEvent={ recordTracksEvent }
		/>
	);

	const partnerManagerCard = (
		<PartnerManagerCard
			partnerManager={ partnerManager }
			state={ overrides.checkIn ?? 'none' }
			isPremier={ tierId === 'premier-partner' }
			isVipPro={ isVipProPartnerOrHigher( tierId ) }
			contactHref={ links.contactSupport }
			onScheduleCall={ onScheduleCall }
			isSchedulingCall={ isSchedulingCall }
			onItemClick={ track }
		/>
	);

	return (
		<VStack spacing={ isSmallViewport ? 4 : 6 } className="a4a-home-v2">
			<TierBar
				stage={ stage }
				tierId={ tierId }
				influencedRevenue={ influencedRevenue }
				contactSupport={ links.contactSupport }
				createdAt={ createdAt }
				recordTracksEvent={ recordTracksEvent }
			/>

			{ isPending && (
				<>
					{ /* The welcome and the tour are the tour modal's job, which opens after signup. */ }
					<ReviewPlan
						answers={ answers }
						callState={ callState }
						links={ {
							marketplace: links.marketplace,
							partnerDirectory: links.partnerDirectory,
							ai: AI_HREF,
						} }
						isProfileInReview={ isDirectoryProfileInReview }
						onScheduleCall={ onScheduleCall }
						isSchedulingCall={ isSchedulingCall }
						onOpenTour={ openTour }
						onItemClick={ track }
						recordTracksEvent={ recordTracksEvent }
					/>
					<LibraryRow libraryHref={ links.library } onItemClick={ track } />
				</>
			) }

			{ stage === 'approved' && ! isLoadingActivity && (
				<>
					{ showEarnings && (
						<div className="a4a-home-v2__cards">
							<InfluencedRevenueCard
								total={ influencedRevenue }
								sources={ influencedRevenueSources }
								tierId={ tierId }
								capabilities={ capabilities }
								hasPartnerDirectoryListing={ hasPartnerDirectoryListing }
								links={ links }
								recordTracksEvent={ recordTracksEvent }
							/>
							<EarningsCard
								agencyId={ agencyId }
								referralsHref={ links.referrals }
								woopaymentsHref={ links.woopayments }
								history={ commissionHistory }
								needsPayoutDetails={ needsPayoutDetails }
								recordTracksEvent={ recordTracksEvent }
							/>
							{ ! hasNextTier && (
								<GrowCard
									agencyId={ agencyId }
									capabilities={ capabilities }
									hasPartnerDirectoryListing={ hasPartnerDirectoryListing }
									links={ links }
									recordTracksEvent={ recordTracksEvent }
								/>
							) }
						</div>
					) }
					{ hasCommissionActivity ? (
						// Earning: who to talk to and lead matching, beside the client sites behind the money.
						<div className="a4a-home-v2__cards">
							{ hasPartnerManager && partnerManagerCard }
							{ showCall && (
								<CallCard
									state={ callState }
									{ ...getEarningCall( tier, influencedRevenue ) }
									isCompact
									onScheduleCall={ onScheduleCall }
									isSchedulingCall={ isSchedulingCall }
									onItemClick={ track }
								/>
							) }
							{ ! showCall && ! hasPartnerManager && (
								<DirectoryCard
									isListed={ hasPartnerDirectoryListing }
									href={ links.partnerDirectory }
									onItemClick={ track }
								/>
							) }
							<SitesCard
								agencyId={ agencyId }
								sitesHref={ links.sites }
								migrationsHref={ links.migrations }
								woopaymentsHref={ links.woopayments }
								recordTracksEvent={ recordTracksEvent }
							/>
							{ ( showMatchingProfileCard || isGettingLeads ) && leadMatchingCard }
						</div>
					) : (
						// Approved, nothing earned yet: the free call beside the first steps to
						// earning, the agency's own setup under them, then the Library.
						<>
							<div className={ showCall ? 'a4a-home-review__row' : undefined }>
								{ showCall && (
									<CallCard
										state={ callState }
										title={ callCopy.title }
										pitch={ callCopy.pitch }
										agenda={ callCopy.points }
										onScheduleCall={ onScheduleCall }
										isSchedulingCall={ isSchedulingCall }
										onItemClick={ track }
									/>
								) }
								<StartEarningCard
									sitesHref={ links.sites }
									woopaymentsHref={ links.woopayments }
									referralsHref={ links.referrals }
									marketplaceHref={ links.marketplace }
									canRefer={ can( REFERRALS_CAPABILITY ) }
									canBuy={ can( 'a4a_read_marketplace' ) }
									onItemClick={ track }
								/>
							</div>
							{ hasPartnerManager && partnerManagerCard }
							{ ( showMatchingProfileCard || isGettingLeads ) && leadMatchingCard }
							<SetupSection
								title={ __( 'Set up your agency' ) }
								count={ 3 }
								onOpenTour={ openTour }
								onItemClick={ track }
							>
								<TeamCard
									agencyId={ agencyId }
									teamHref={ TEAM_HREF }
									canInvite={ can( INVITE_USERS_CAPABILITY ) }
									onItemClick={ track }
								/>
								<DirectoryProfileCard
									isInReview={ isDirectoryProfileInReview }
									href={ links.partnerDirectory }
									onItemClick={ track }
								/>
								<AiCard
									aiHref={ AI_HREF }
									onItemClick={ track }
									recordTracksEvent={ recordTracksEvent }
								/>
							</SetupSection>
							<LibraryRow libraryHref={ links.library } onItemClick={ track } />
						</>
					) }
					{ hasCommissionActivity && ! showEarnings && (
						<GrowthCard
							capabilities={ capabilities }
							hasPartnerDirectoryListing={ hasPartnerDirectoryListing }
							tierId={ tierId }
							links={ links }
							recordTracksEvent={ recordTracksEvent }
						/>
					) }
					{ showContactOptionsAnnouncement && links.leadMatching && (
						<SingleEventCard
							event={ getLeadMatchingContactAnnouncement( links.leadMatching ) }
							shouldUseRouterLink
							recordTracksEvent={ recordTracksEvent }
						/>
					) }
				</>
			) }

			<NewsRow agencyId={ agencyId } recordTracksEvent={ recordTracksEvent } />
		</VStack>
	);
}
