import { userPreferenceOptimisticMutation } from '@automattic/api-queries';
import { useMutation } from '@tanstack/react-query';
import { __experimentalVStack as VStack } from '@wordpress/components';
import { useViewportMatch } from '@wordpress/compose';
import { __, sprintf } from '@wordpress/i18n';
import {
	calendar,
	commentAuthorAvatar,
	currencyDollar,
	globe,
	pages,
	store,
} from '@wordpress/icons';
import { Notice, NoticeActionButton } from '../../../components/notice';
import { WELCOME_BAND_DISMISSED_PREFERENCE } from '../../onboarding-tour/welcome-band';
import getCurrentAgencyTier from '../../tiers/get-current-agency-tier';
import { TIER_OVERVIEW_CONTENT } from '../constants';
import { SingleEventCard } from '../event-card';
import { getLeadMatchingContactAnnouncement } from '../events';
import GrowthCard from '../growth-card';
import MatchingProfileCard from '../matching-profile-card';
import ActionList from './action-list';
import EarningsCard from './earnings-card';
import GrowCard from './grow-card';
import InfluencedRevenueCard from './influenced-revenue-card';
import NewsRow from './news-row';
import PreviewCards from './preview-cards';
import TierBar, { getStepCenter } from './tier-bar';
import type { ActionItem } from './action-list';
import type { PreviewItem } from './preview-cards';
import type { AgencyTierType, RecordTracksEvent } from '../../tiers/types';
import type { AgencyOverviewLinks } from '../overview-content';
import type { Agency, AgencyApprovalStatus, AgencyPartnerManager } from '@automattic/api-core';
import type { CSSProperties } from 'react';

import './style.scss';

const REFERRALS_CAPABILITY = 'a4a_read_referrals';

export interface HomeV2Props {
	agencyId: number;
	tierId?: AgencyTierType;
	influencedRevenue: number;
	/** This year's influenced revenue by source, when known (not sent by the API yet). */
	influencedRevenueSources?: Agency[ 'influenced_revenue_by_source' ];
	approvalStatus?: AgencyApprovalStatus | '';
	capabilities?: string[];
	hasPartnerDirectoryListing?: boolean;
	showMatchingProfileCard?: boolean;
	matchingProfileAnswered?: number;
	showContactOptionsAnnouncement?: boolean;
	links: AgencyOverviewLinks & { library: string; vipHosting?: string };
	/** Shown while the welcome band's rule would show it: under review, or new and first tier. */
	showGreeting?: boolean;
	firstName?: string;
	/** Any referral or WooPayments activity yet; until then approved agencies get “Get started”. */
	hasCommissionActivity?: boolean;
	/** Holds the stage list back until activity is known, so it doesn't swap after load. */
	isLoadingActivity?: boolean;
	onScheduleCall: () => void;
	isSchedulingCall?: boolean;
	onTakeTour: () => void;
	partnerManager?: AgencyPartnerManager | null;
	/** When the agency signed up. */
	createdAt?: string;
	recordTracksEvent?: RecordTracksEvent;
}

function Greeting( {
	isPending,
	firstName,
	pointerX,
	onTakeTour,
}: {
	isPending: boolean;
	pointerX: string;
	firstName?: string;
	onTakeTour: () => void;
} ) {
	// Shares the welcome band's dismissal, so closing either hides both for good.
	const { mutate: saveDismissed } = useMutation(
		userPreferenceOptimisticMutation( WELCOME_BAND_DISMISSED_PREFERENCE )
	);
	let text: string = isPending
		? __( 'Welcome. We’re reviewing your account. Most are approved within one business day.' )
		: __( 'Your account is ready.' );
	if ( firstName ) {
		text = isPending
			? sprintf(
					/* translators: %s is the user's first name */
					__(
						'Welcome, %s. We’re reviewing your account. Most are approved within one business day.'
					),
					firstName
				)
			: sprintf(
					/* translators: %s is the user's first name */
					__( 'Your account is ready, %s.' ),
					firstName
				);
	}
	// The caret sits under the middle of the step in progress; the track is as wide as this notice.
	return (
		<div
			className="a4a-home-you-are-here"
			style={ { '--a4a-pointer-x': pointerX } as CSSProperties }
		>
			<Notice
				title={ __( 'You are here' ) }
				actions={
					<NoticeActionButton variant="outline" onClick={ onTakeTour }>
						{ __( 'Take the tour' ) }
					</NoticeActionButton>
				}
				onClose={ () => saveDismissed( true ) }
			>
				{ text }
			</Notice>
		</div>
	);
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
	approvalStatus,
	capabilities,
	hasPartnerDirectoryListing,
	showMatchingProfileCard,
	matchingProfileAnswered = 0,
	showContactOptionsAnnouncement,
	links,
	showGreeting,
	firstName,
	hasCommissionActivity,
	isLoadingActivity,
	onScheduleCall,
	isSchedulingCall,
	onTakeTour,
	partnerManager,
	createdAt,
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
	const can = ( capability: string ) => ! capabilities || capabilities.includes( capability );
	const canAccessEarnings = can( REFERRALS_CAPABILITY );
	const track = ( id: string ) =>
		recordTracksEvent?.( 'calypso_a4a_home_v2_action_click', { action_id: id, stage } );

	const advisorCall: ActionItem = {
		id: 'advisor-call',
		icon: calendar,
		title: __( 'Book your free advisor call' ),
		description: __( '30 minutes with a growth specialist' ),
		actionLabel: __( 'Book' ),
		onClick: onScheduleCall,
		isBusy: isSchedulingCall,
		isPrimary: true,
	};

	const waitItems: ActionItem[] = [
		advisorCall,
		{
			id: 'library',
			icon: pages,
			title: __( 'Read the Library' ),
			description: __( 'Guides to learn, sell, manage and grow' ),
			actionLabel: __( 'Read' ),
			href: links.library,
		},
	];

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

	const getStartedItems: ActionItem[] = [
		...( ( tier?.level ?? 0 ) === 0 ? [ advisorCall ] : [] ),
		...( can( REFERRALS_CAPABILITY )
			? [
					{
						id: 'first-referral',
						icon: globe,
						title: __( 'Refer your first client' ),
						description: __( 'Earn up to 50% recurring commission' ),
						actionLabel: __( 'Refer' ),
						href: links.referrals,
					},
					{
						id: 'woopayments',
						icon: currencyDollar,
						title: __( 'Set up WooPayments' ),
						description: __( 'Revenue share on every store' ),
						actionLabel: __( 'Set up' ),
						href: links.woopayments,
					},
				]
			: [] ),
		...( can( 'a4a_read_marketplace' )
			? [
					{
						id: 'marketplace',
						icon: store,
						title: __( 'Explore the Marketplace' ),
						description: __( '60+ products at agency prices' ),
						actionLabel: __( 'Explore' ),
						href: links.marketplace,
					},
				]
			: [] ),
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
				{ showGreeting && ! isRejected && (
					<Greeting
						isPending={ isPending }
						firstName={ firstName }
						pointerX={ getStepCenter( stage, tierId ) }
						onTakeTour={ onTakeTour }
					/>
				) }
			</VStack>

			{ isPending && (
				<>
					<ActionList title={ __( 'While you wait' ) } items={ waitItems } onItemClick={ track } />
					<PreviewCards items={ previews } />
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
					{ ! hasCommissionActivity && (
						<ActionList
							title={ __( 'Get started' ) }
							items={
								// One primary button a screen: the partner manager's check-in wins.
								partnerItems.length
									? getStartedItems.map( ( item ) => ( { ...item, isPrimary: false } ) )
									: getStartedItems
							}
							onItemClick={ track }
						/>
					) }
					{ showEarnings && (
						<div className="a4a-home-v2__cards">
							{ influencedRevenueSources && influencedRevenue > 0 && (
								<InfluencedRevenueCard
									total={ influencedRevenue }
									sources={ influencedRevenueSources }
								/>
							) }
							<EarningsCard
								agencyId={ agencyId }
								referralsHref={ links.referrals }
								woopaymentsHref={ links.woopayments }
								recordTracksEvent={ recordTracksEvent }
							/>
							<GrowCard
								tierId={ tierId }
								influencedRevenue={ influencedRevenue }
								capabilities={ capabilities }
								hasPartnerDirectoryListing={ hasPartnerDirectoryListing }
								links={ links }
								recordTracksEvent={ recordTracksEvent }
							/>
						</div>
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
