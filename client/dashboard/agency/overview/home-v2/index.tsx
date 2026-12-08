import { __experimentalVStack as VStack } from '@wordpress/components';
import { useViewportMatch } from '@wordpress/compose';
import { __ } from '@wordpress/i18n';
import { commentAuthorAvatar, globe } from '@wordpress/icons';
import { usePrototypeOverrides } from '../../components/prototype-controls/use-prototype-overrides';
import getCurrentAgencyTier from '../../tiers/get-current-agency-tier';
import { getNextTier } from '../../tiers/influenced-revenue';
import { TIER_OVERVIEW_CONTENT } from '../constants';
import { SingleEventCard } from '../event-card';
import { getLeadMatchingContactAnnouncement } from '../events';
import GrowthCard from '../growth-card';
import MatchingProfileCard from '../matching-profile-card';
import ActionList from './action-list';
import CallCard from './call-card';
import EarningsCard from './earnings-card';
import GrowCard from './grow-card';
import InfluencedRevenueCard from './influenced-revenue-card';
import NewsRow from './news-row';
import PreviewCards from './preview-cards';
import StartEarningCard from './start-earning-card';
import TierBar from './tier-bar';
import WaitCards, { LibraryRow } from './wait-cards';
import type { ActionItem } from './action-list';
import type { PreviewItem } from './preview-cards';
import type { AgencyTierType, RecordTracksEvent } from '../../tiers/types';
import type { AgencyOverviewLinks } from '../overview-content';
import type { Agency, AgencyApprovalStatus, AgencyPartnerManager } from '@automattic/api-core';

import './style.scss';

const REFERRALS_CAPABILITY = 'a4a_read_referrals';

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
	showMatchingProfileCard?: boolean;
	matchingProfileAnswered?: number;
	showContactOptionsAnnouncement?: boolean;
	links: AgencyOverviewLinks & { library: string; vipHosting?: string };
	firstName?: string;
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
 * Home, layout B (Dec 2026 try, behind `a4a-home-v2`): a tier bar on top, a one-line
 * greeting, one column of what to do for the agency's stage, and news as a full row.
 * Helpful links are folded in: support in the header, the tour in the greeting,
 * incentives in the tier bar, VIP hosting beside the partner manager.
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
	showMatchingProfileCard,
	matchingProfileAnswered = 0,
	showContactOptionsAnnouncement,
	links,
	firstName,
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
	const callState = usePrototypeOverrides().call ?? 'none';

	const previews: PreviewItem[] = [
		{
			id: 'refer',
			title: __( 'Refer products & hosting' ),
			description: __( 'Earn up to 50% recurring commission on client purchases.' ),
		},
		{
			id: 'purchase',
			title: __( 'Buy at agency prices' ),
			description: __( 'Wholesale discounts on 60+ products & hosting.' ),
		},
		{
			id: 'woopayments',
			title: __( 'Revenue share with WooPayments' ),
			description: __( 'Earn on payment volume across your client stores.' ),
		},
		{
			id: 'directory',
			title: __( 'Partner Directory listing' ),
			description: __( 'Opens at Agency Partner, $1,200 influenced revenue.' ),
		},
	];

	const hasPartnerManager = !! tier && TIER_OVERVIEW_CONTENT[ tier.id ]?.hasPartnerManager;
	const partnerItems: ActionItem[] = hasPartnerManager
		? [
				{
					id: 'partner-manager',
					icon: commentAuthorAvatar,
					title: partnerManager?.name ?? __( 'Your partner manager' ),
					description: __( 'Get strategic guidance from your partner manager.' ),
					actionLabel: __( 'Schedule a check-in' ),
					onClick: onScheduleCall,
					isBusy: isSchedulingCall,
					isPrimary: true,
				},
				...( links.vipHosting
					? [
							{
								id: 'vip-hosting',
								icon: globe,
								title: __( 'Refer your client to VIP hosting' ),
								description: __( 'Higher VIP referral commissions' ),
								actionLabel: __( 'Refer' ),
								href: links.vipHosting,
							},
						]
					: [] ),
			]
		: [];

	const showEarnings = stage === 'approved' && hasCommissionActivity && canAccessEarnings;
	// Approved and nothing earned yet: the welcome letter, with how to start, until earnings take its place.
	const showWelcome = stage === 'approved' && ! isLoadingActivity && ! hasCommissionActivity;
	// The free call is for new agencies; partner managers take over from Pro.
	const showCall = ( tier?.level ?? 0 ) === 0 && ! hasPartnerManager;

	return (
		<VStack spacing={ isSmallViewport ? 4 : 6 } className="a4a-home-v2">
			<VStack spacing={ 3 }>
				<TierBar
					stage={ stage }
					tierId={ tierId }
					influencedRevenue={ influencedRevenue }
					contactSupport={ links.contactSupport }
					createdAt={ createdAt }
					recordTracksEvent={ recordTracksEvent }
				/>
				{ showWelcome && (
					<WaitCards
						stage="approved"
						firstName={ firstName }
						onScheduleCall={ onScheduleCall }
						isSchedulingCall={ isSchedulingCall }
						onItemClick={ track }
						aside={
							<StartEarningCard
								referralsHref={ links.referrals }
								marketplaceHref={ links.marketplace }
								canRefer={ can( REFERRALS_CAPABILITY ) }
								canBuy={ can( 'a4a_read_marketplace' ) }
								onItemClick={ track }
							/>
						}
					/>
				) }
			</VStack>

			{ isPending && (
				<>
					{ /* The welcome and the tour are the tour modal's job, which opens after signup. */ }
					<div className="a4a-home-v2__pending">
						<CallCard
							state={ callState }
							onScheduleCall={ onScheduleCall }
							isSchedulingCall={ isSchedulingCall }
							onItemClick={ track }
						/>
						<PreviewCards items={ previews } />
					</div>
					<LibraryRow libraryHref={ links.library } onItemClick={ track } />
				</>
			) }

			{ stage === 'approved' && ! isLoadingActivity && (
				<>
					{ partnerItems.length > 0 && (
						<ActionList
							title={ __( 'Your partner manager' ) }
							items={ partnerItems }
							onItemClick={ track }
						/>
					) }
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
									tierId={ tierId }
									influencedRevenue={ influencedRevenue }
									capabilities={ capabilities }
									hasPartnerDirectoryListing={ hasPartnerDirectoryListing }
									links={ links }
									recordTracksEvent={ recordTracksEvent }
								/>
							) }
						</div>
					) }
					{ showCall && (
						<CallCard
							state={ callState }
							onScheduleCall={ onScheduleCall }
							isSchedulingCall={ isSchedulingCall }
							onItemClick={ track }
						/>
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
