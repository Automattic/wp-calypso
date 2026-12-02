import { formatCurrency, formatNumberCompact } from '@automattic/number-formatters';
import { Button, Icon, Popover, __experimentalVStack as VStack } from '@wordpress/components';
import { useViewportMatch } from '@wordpress/compose';
import { __, sprintf } from '@wordpress/i18n';
import {
	chartBar,
	commentAuthorAvatar,
	commentAuthorName,
	currencyDollar,
	envelope,
	key,
	megaphone,
	payment,
	people,
	starFilled,
	starHalf,
	tag,
	trendingUp,
} from '@wordpress/icons';
import { Link, Progress } from '@wordpress/ui';
import clsx from 'clsx';
import { useEffect, useRef, useState } from 'react';
import { useLocale } from '../../../app/locale';
import { Notice, NoticeActionButton, NoticeActionLink } from '../../../components/notice';
import { Text } from '../../../components/text';
import { formatDate } from '../../../utils/datetime';
import { getReportAllowance } from '../../amplify/constants';
import { getMarketplaceReferHostingRoute } from '../../marketplace/paths';
import {
	PARTNER_DIRECTORY_LEAD_MATCHING_ROUTE,
	PARTNER_DIRECTORY_ROUTE,
} from '../../partner-directory/paths';
import { ALL_TIERS, TARGET_INFLUENCED_REVENUE } from '../../tiers/constants';
import getCurrentAgencyTier from '../../tiers/get-current-agency-tier';
import { getInfluencedRevenueProgress } from '../../tiers/influenced-revenue';
import { PROGRAM_INCENTIVES_URL } from '../constants';
import OverviewLinkButton from '../overview-link-button';
import type { AgencyTierType, RecordTracksEvent, TierItem } from '../../tiers/types';
import type { IconType } from '@wordpress/components';
import type { ReactNode } from 'react';

// Set in style.scss so a hovered segment can darken it.
const PROGRESS_COLOR = 'var( --a4a-tier-indicator )';
const HOVER_CLOSE_DELAY_MS = 150;
// Matches .a4a-home-tier-bar__details: min( 360px, 100vw - 32px ).
const CARD_WIDTH = 360;
const VIEWPORT_MARGIN = 16;
// A collapsed step's width, and the seam between steps (column-gap in style.scss).
const COLLAPSED_STEP_PX = 24;
const SEAM_PX = 2;

const formatAmount = ( value: number ) => formatCurrency( value, 'USD', { stripZeros: true } );

type TierStatus = 'unlocked' | 'next' | 'locked';

/** Short names for the track, where five full tier names won't fit on one line. */
function getShortName( tier: TierItem ) {
	switch ( tier.id ) {
		case 'emerging-partner':
			return __( 'Approved' );
		case 'agency-partner':
			return __( 'Partner' );
		case 'pro-agency-partner':
			return __( 'Pro' );
		case 'vip-pro-agency-partner':
			return __( 'VIP' );
		case 'premier-partner':
			return __( 'Premier' );
		default:
			return tier.name;
	}
}

interface TierBarProps {
	stage: 'pending' | 'rejected' | 'approved';
	tierId?: AgencyTierType;
	influencedRevenue: number;
	/** A URL, or a callback that opens the contact form; offered to rejected agencies. */
	contactSupport?: string | ( () => void );
	/** When the agency signed up, for the Joined step's card. */
	createdAt?: string;
	recordTracksEvent?: RecordTracksEvent;
}

/**
 * What a tier takes, as shown on the track beside its name: a revenue target, short when it's
 * big ($100K). The top two also need an invitation, which their cards say.
 */
function getTierTarget( tier: TierItem ) {
	if ( tier.level === 0 ) {
		return __( 'Approval' );
	}
	const target = TARGET_INFLUENCED_REVENUE[ tier.id ];
	return target >= 10000
		? sprintf(
				/* translators: %s is a short amount in US dollars, e.g. 100K */
				__( '$%s' ),
				formatNumberCompact( target )
			)
		: formatAmount( target );
}

function getStatusLabel( tier: TierItem, status: TierStatus, toGo: string ) {
	if ( status === 'unlocked' ) {
		return tier.level === 0 ? __( 'Done' ) : __( 'Unlocked' );
	}
	if ( status === 'next' ) {
		return toGo;
	}
	return getTierTarget( tier );
}

interface BenefitLine {
	icon: IconType;
	title: string;
	description: string;
	/** Where to go to use it, once it's unlocked. */
	action?: { label: string; href: string };
}

/** What each tier adds, in plain words. From tiers/constants.ts and the program pages. */
function getTierBenefits( tier: TierItem ): BenefitLine[] {
	const reports = ( count: number ) => ( {
		icon: chartBar,
		title: sprintf(
			/* translators: %d is a number of Prospect Reports */
			__( '%d Prospect Reports a month' ),
			count
		),
		description: __( 'Audit a prospect’s homepage and pitch them the fixes.' ),
	} );
	switch ( tier.id ) {
		case 'emerging-partner':
			return [
				{
					icon: people,
					title: __( 'Referral commissions' ),
					description: __( 'Earn up to 50% recurring commission on client purchases you refer.' ),
				},
				{
					icon: tag,
					title: __( 'Agency pricing' ),
					description: __(
						'Buy hosting and products at agency prices, and resell at standard rates.'
					),
				},
				{
					icon: payment,
					title: __( 'WooPayments revenue share' ),
					description: __( 'Earn on payment volume across your client stores.' ),
				},
				reports( getReportAllowance( tier.id ) ),
			];
		case 'agency-partner':
			return [
				{
					icon: commentAuthorAvatar,
					title: __( 'Partner Directory listing' ),
					description: __( 'Clients looking for an agency find you in Automattic’s directories.' ),
				},
				{
					icon: starFilled,
					title: __( 'Partner badges' ),
					description: __( 'Show your status on your site and in proposals.' ),
				},
				reports( getReportAllowance( tier.id ) ),
				{
					icon: key,
					title: __( 'Early access' ),
					description: __( 'Try new Automattic products and features first.' ),
				},
			];
		case 'pro-agency-partner':
			return [
				{
					icon: envelope,
					title: __( 'Qualified leads' ),
					description: __( 'Automattic’s sales teams send you pre-qualified clients.' ),
				},
				{
					icon: commentAuthorName,
					title: __( 'A partner manager' ),
					description: __( 'One person at Automattic for strategy and growth.' ),
				},
				{
					icon: starHalf,
					title: __( 'Co-marketing' ),
					description: __( 'Case studies and co-branded campaigns with Automattic brands.' ),
				},
				reports( getReportAllowance( tier.id ) ),
			];
		case 'vip-pro-agency-partner':
			return [
				{
					icon: currencyDollar,
					title: __( '15% on VIP referrals' ),
					description: __( 'A one-time commission on each WordPress VIP client you refer.' ),
				},
				{
					icon: payment,
					title: __( 'Annual extension credits' ),
					description: __( 'Credits toward WooCommerce and Jetpack extensions every year.' ),
				},
				reports( getReportAllowance( tier.id ) ),
			];
		case 'premier-partner':
			return [
				{
					icon: trendingUp,
					title: __( 'Parse.ly for three months' ),
					description: __( 'Content analytics for your agency, free for three months.' ),
				},
				{
					icon: megaphone,
					title: __( 'Marketing funds' ),
					description: __( 'Funding for co-marketing, on application.' ),
				},
			];
		default:
			return [];
	}
}

/** Once a tier is unlocked, the card turns its benefits into things to do now. */
function getTierActions( tier: TierItem ): BenefitLine[] {
	const reports = ( count: number ) => ( {
		icon: chartBar,
		title: __( 'Run a Prospect Report' ),
		description: sprintf(
			/* translators: %d is a number of Prospect Reports */
			__( 'Audit a prospect’s homepage and pitch them the fixes. %d a month.' ),
			count
		),
		action: { label: __( 'Run a report' ), href: '/prospect-reports' },
	} );
	switch ( tier.id ) {
		case 'emerging-partner':
			return [
				{
					icon: people,
					title: __( 'Refer a client' ),
					description: __( 'Earn up to 50% recurring commission on what they buy.' ),
					action: { label: __( 'Start a referral' ), href: '/referrals' },
				},
				{
					icon: tag,
					title: __( 'Buy at agency prices' ),
					description: __( 'Hosting and products for your clients, resold at standard rates.' ),
					action: { label: __( 'Open the marketplace' ), href: '/marketplace' },
				},
				{
					icon: payment,
					title: __( 'Connect WooPayments' ),
					description: __( 'Earn on payment volume across your client stores.' ),
					action: { label: __( 'Set up WooPayments' ), href: '/woopayments' },
				},
				reports( getReportAllowance( tier.id ) ),
			];
		case 'agency-partner':
			return [
				{
					icon: commentAuthorAvatar,
					title: __( 'Fill in your directory listing' ),
					description: __( 'Clients looking for an agency find you in Automattic’s directories.' ),
					action: { label: __( 'Edit your listing' ), href: PARTNER_DIRECTORY_ROUTE },
				},
				{
					icon: starFilled,
					title: __( 'Add your Partner badge' ),
					description: __( 'Show your status on your site and in proposals.' ),
					action: { label: __( 'Download badges' ), href: '/tiers' },
				},
				reports( getReportAllowance( tier.id ) ),
			];
		case 'pro-agency-partner':
			return [
				{
					icon: envelope,
					title: __( 'Get qualified leads' ),
					description: __(
						'Tell us which clients you want, and our sales teams send them your way.'
					),
					action: {
						label: __( 'Set lead preferences' ),
						href: PARTNER_DIRECTORY_LEAD_MATCHING_ROUTE,
					},
				},
				{
					icon: commentAuthorName,
					title: __( 'Talk to your partner manager' ),
					description: __( 'One person at Automattic for strategy, growth and co-marketing.' ),
				},
				reports( getReportAllowance( tier.id ) ),
			];
		case 'vip-pro-agency-partner':
			return [
				{
					icon: currencyDollar,
					title: __( 'Refer a VIP client' ),
					description: __( 'Earn a 15% one-time commission on each WordPress VIP client.' ),
					action: {
						label: __( 'Refer to VIP' ),
						href: getMarketplaceReferHostingRoute( 'enterprise' ),
					},
				},
				{
					icon: payment,
					title: __( 'Use your extension credits' ),
					description: __( 'Credits toward WooCommerce and Jetpack extensions every year.' ),
				},
			];
		default:
			return getTierBenefits( tier );
	}
}

/** A hover card: the step and where you stand, then its body. */
function DetailsCard( {
	title,
	meta,
	children,
}: {
	title: string;
	/** Only what the bar doesn't already say. */
	meta?: string;
	children: ReactNode;
} ) {
	return (
		<>
			<div className="a4a-home-tier-bar__details-head">
				<Text size={ 15 } weight={ 500 } lineHeight="20px">
					{ title }
				</Text>
				{ meta && (
					<Text size={ 13 } lineHeight="20px" variant="muted">
						{ meta }
					</Text>
				) }
			</div>
			<VStack spacing={ 4 } className="a4a-home-tier-bar__details-body">
				{ children }
			</VStack>
		</>
	);
}

/** The card's heading: what it takes to unlock the tier, or that you have. */
function getDetailsHeading( tier: TierItem, status: TierStatus ) {
	const isUnlocked = status === 'unlocked';
	switch ( tier.id ) {
		case 'emerging-partner':
			return isUnlocked ? __( 'Now you can:' ) : __( 'Get approved to unlock:' );
		case 'agency-partner':
			return isUnlocked ? __( 'As a Partner, you can:' ) : __( 'Become a Partner to unlock:' );
		case 'pro-agency-partner':
			return isUnlocked ? __( 'As a Pro, you can:' ) : __( 'Become a Pro to unlock:' );
		case 'vip-pro-agency-partner':
			return isUnlocked ? __( 'As a VIP, you can:' ) : __( 'Become a VIP to unlock:' );
		case 'premier-partner':
			return isUnlocked ? __( 'As a Premier, you can:' ) : __( 'Become a Premier to unlock:' );
		default:
			return tier.name;
	}
}

function TierDetails( { tier, status }: { tier: TierItem; status: TierStatus } ) {
	// The bar already shows the status and target, so the card is what the tier unlocks.
	return (
		<DetailsCard
			title={ getDetailsHeading( tier, status ) }
			meta={
				tier.level >= 3 && status !== 'unlocked'
					? sprintf(
							/* translators: %s is an influenced revenue target, e.g. $100,000 */
							__( '%s in influenced revenue, by invitation' ),
							formatAmount( TARGET_INFLUENCED_REVENUE[ tier.id ] )
						)
					: undefined
			}
		>
			<ul className="a4a-home-tier-bar__benefits">
				{ ( status === 'unlocked' ? getTierActions( tier ) : getTierBenefits( tier ) ).map(
					( benefit ) => (
						<li key={ benefit.title } className="a4a-home-tier-bar__benefit">
							<span aria-hidden="true" className="a4a-home-tier-bar__benefit-icon">
								<Icon icon={ benefit.icon } size={ 24 } />
							</span>
							<span>
								<Text as="p" size={ 13 } weight={ 500 } lineHeight="20px">
									{ benefit.title }
								</Text>
								<Text as="p" size={ 13 } lineHeight="20px" variant="muted">
									{ benefit.description }
								</Text>
								{ benefit.action && (
									<span className="a4a-home-tier-bar__benefit-action">
										<OverviewLinkButton href={ benefit.action.href } variant="link">
											{ benefit.action.label }
										</OverviewLinkButton>
									</span>
								) }
							</span>
						</li>
					)
				) }
			</ul>
			<Text size={ 13 } lineHeight="20px" variant="muted">
				{ status === 'next' && tier.level > 0 && (
					<span>
						{ __(
							'Influenced revenue counts referrals, purchases at agency prices, and WooPayments volume on client stores.'
						) }{ ' ' }
					</span>
				) }
				<Link href={ PROGRAM_INCENTIVES_URL } openInNewTab>
					{ __( 'All tier benefits' ) }
				</Link>
			</Text>
		</DetailsCard>
	);
}

function ReviewDetails( {
	isPending,
	contactSupport,
}: {
	isPending: boolean;
	contactSupport?: string | ( () => void );
} ) {
	if ( ! isPending ) {
		return (
			<DetailsCard title={ __( 'Reviewed' ) }>
				<Text size={ 13 } lineHeight="20px" variant="muted">
					{ __( 'We reviewed your agency and approved it for the program.' ) }
				</Text>
			</DetailsCard>
		);
	}
	return (
		<DetailsCard title={ __( 'We’re reviewing your agency' ) }>
			<Text size={ 13 } lineHeight="20px">
				{ __(
					'We check that your agency builds or manages client sites, using the details from your signup. Most are approved within one business day.'
				) }
			</Text>
			{ contactSupport && (
				<Button
					variant="link"
					href={ typeof contactSupport === 'string' ? contactSupport : undefined }
					onClick={ typeof contactSupport === 'function' ? contactSupport : undefined }
				>
					{ __( 'Questions? Contact us' ) }
				</Button>
			) }
		</DetailsCard>
	);
}

/**
 * A step's name on the left and where it stands on the right, on one line above its part of the
 * bar. A dot in the seam after it marks the milestone it leads to; the step in progress is striped.
 */
/** A check sized for the 14px dot; the icon set's check is drawn for 24px and blurs at this size. */
function DotCheck() {
	return (
		<svg width="8" height="8" viewBox="0 0 8 8" aria-hidden="true">
			<path
				d="M1.25 4.25 3.1 6 6.75 2"
				fill="none"
				stroke="currentColor"
				strokeWidth="1.5"
				strokeLinecap="round"
				strokeLinejoin="round"
			/>
		</svg>
	);
}

function SegmentBody( {
	label,
	value,
	fill,
	isUnlocked,
	isNext,
	isWaiting,
	ariaLabel,
	start,
	marker,
}: {
	marker?: string;
	/** Under review: grey stripes, a wait rather than progress. */
	isWaiting?: boolean;
	/** The first step also carries the bar's starting point: Joined, and when. */
	start?: { label: string; value?: string };
	label: string;
	value: string;
	fill: number;
	isUnlocked: boolean;
	isNext: boolean;
	ariaLabel: string;
} ) {
	return (
		<>
			<span className="a4a-home-tier-bar__segment-text">
				{ start && (
					<Text
						size={ 13 }
						lineHeight="20px"
						weight={ 500 }
						className="a4a-home-tier-bar__segment-start"
					>
						{ start.label }
					</Text>
				) }
				<Text
					size={ 13 }
					lineHeight="20px"
					weight={ 500 }
					className="a4a-home-tier-bar__segment-name"
				>
					{ label }
				</Text>
			</span>
			<span
				className={ clsx( 'a4a-home-tier-bar__bar', {
					'is-next': isNext,
					'is-waiting': isWaiting,
					'is-complete': fill >= 100,
				} ) }
			>
				<Progress.Root
					className="a4a-home-tier-bar__segment-progress"
					value={ fill }
					aria-label={ `${ ariaLabel }: ${ value }` }
				>
					<Progress.Track className="a4a-home-tier-bar__track-bar">
						<Progress.Indicator color={ PROGRESS_COLOR } />
					</Progress.Track>
				</Progress.Root>
				{ start && (
					<span className="a4a-home-tier-bar__dot is-start is-done" aria-hidden="true">
						<DotCheck />
					</span>
				) }
				{ marker && (
					<span
						className={ clsx( 'a4a-home-tier-bar__marker', { 'is-past-half': fill > 50 } ) }
						style={ { insetInlineStart: `${ fill }%` } }
						aria-hidden="true"
					>
						<span className="a4a-home-tier-bar__marker-badge">{ marker }</span>
					</span>
				) }
				<span
					className={ clsx( 'a4a-home-tier-bar__dot', { 'is-done': fill >= 100 } ) }
					aria-hidden="true"
				>
					{ fill >= 100 && <DotCheck /> }
				</span>
			</span>
			<span className="a4a-home-tier-bar__segment-meta">
				{ start?.value && (
					<Text
						size={ 13 }
						lineHeight="20px"
						variant="muted"
						className="a4a-home-tier-bar__segment-start"
					>
						{ start.value }
					</Text>
				) }
				<Text
					size={ 13 }
					lineHeight="20px"
					variant={ isNext || isUnlocked ? undefined : 'muted' }
					className={ clsx( 'a4a-home-tier-bar__segment-value', {
						'is-next': isNext,
						'is-unlocked': isUnlocked,
					} ) }
				>
					{ value }
				</Text>
			</span>
		</>
	);
}

interface TrackStep {
	id: string;
	label: string;
	value: string;
	fill: number;
	isUnlocked: boolean;
	isNext: boolean;
	ariaLabel: string;
	details: ReactNode;
	start?: { label: string; value?: string };
	isWaiting?: boolean;
	/** Where the agency is now, marked at the end of the fill: this year's influenced revenue. */
	marker?: string;
	/** Tiers before the agency's own, once approved: a short stub with no text, still there to hover. */
	isCollapsed?: boolean;
}

/**
 * Every step as one segmented bar, with one card under it. The card follows the pointer from
 * segment to segment and shows the one you're on; clicking or tapping a segment pins it.
 */
function TierTrack( {
	steps,
	gridColumns,
	recordTracksEvent,
}: {
	steps: TrackStep[];
	gridColumns: string;
	recordTracksEvent?: RecordTracksEvent;
} ) {
	const [ active, setActive ] = useState< {
		id: string;
		anchor: HTMLElement;
		alignEnd: boolean;
	} | null >( null );
	const [ isPinned, setIsPinned ] = useState( false );
	// The card slides between segments, but not on its way in: it is first placed at the page's
	// top left, and sliding from there looks broken. Sliding turns on once it has been placed.
	const [ canSlide, setCanSlide ] = useState( false );
	const isOpen = !! active;
	useEffect( () => {
		if ( ! isOpen ) {
			setCanSlide( false );
			return;
		}
		let second = 0;
		const first = requestAnimationFrame( () => {
			second = requestAnimationFrame( () => setCanSlide( true ) );
		} );
		return () => {
			cancelAnimationFrame( first );
			cancelAnimationFrame( second );
		};
	}, [ isOpen ] );
	const closeTimer = useRef< ReturnType< typeof setTimeout > >( undefined );
	const cardRef = useRef< HTMLDivElement >( null );
	const activeStep = steps.find( ( step ) => step.id === active?.id );

	useEffect( () => {
		// A pinned card takes focus itself, not its link, so Escape and clicking away close it
		// without a focus ring on anything inside.
		if ( isPinned ) {
			cardRef.current?.focus();
		}
	}, [ isPinned ] );

	const show = ( id: string, anchor: HTMLElement ) => {
		clearTimeout( closeTimer.current );
		if ( id !== active?.id ) {
			recordTracksEvent?.( 'calypso_a4a_home_v2_tier_details_open', { tier: id } );
		}
		// Left-aligned with the segment, unless that runs off the screen: then right-aligned with it.
		const rect = anchor.getBoundingClientRect();
		const width = Math.min( CARD_WIDTH, window.innerWidth - VIEWPORT_MARGIN * 2 );
		const alignEnd = rect.left + width > window.innerWidth - VIEWPORT_MARGIN;
		setActive( { id, anchor, alignEnd } );
	};
	const keepOpen = () => clearTimeout( closeTimer.current );
	const closeSoon = () => {
		if ( isPinned ) {
			return;
		}
		clearTimeout( closeTimer.current );
		closeTimer.current = setTimeout( () => setActive( null ), HOVER_CLOSE_DELAY_MS );
	};
	const close = () => {
		clearTimeout( closeTimer.current );
		setIsPinned( false );
		setActive( null );
	};

	return (
		<div
			className="a4a-home-tier-bar__track"
			style={ { gridTemplateColumns: gridColumns } }
			onMouseLeave={ closeSoon }
		>
			{ steps.map( ( step ) => (
				<button
					key={ step.id }
					type="button"
					className={ clsx( 'a4a-home-tier-bar__segment', {
						'is-open': step.id === active?.id,
						'is-selected': isPinned && step.id === active?.id,
						'is-collapsed': step.isCollapsed,
					} ) }
					aria-expanded={ isPinned && step.id === active?.id }
					onMouseEnter={ ( event ) => {
						if ( ! isPinned ) {
							show( step.id, event.currentTarget );
						}
					} }
					onClick={ ( event ) => {
						if ( isPinned && step.id === active?.id ) {
							close();
							return;
						}
						show( step.id, event.currentTarget );
						setIsPinned( true );
					} }
				>
					<SegmentBody
						label={ step.label }
						value={ step.value }
						fill={ step.fill }
						isUnlocked={ step.isUnlocked }
						isNext={ step.isNext }
						ariaLabel={ step.ariaLabel }
						start={ step.start }
						isWaiting={ step.isWaiting }
						marker={ step.marker }
					/>
				</button>
			) ) }
			{ active && activeStep && (
				<Popover
					anchor={ active.anchor }
					placement={ active.alignEnd ? 'bottom-end' : 'bottom-start' }
					offset={ 4 }
					shift
					focusOnMount={ false }
					className={ clsx( 'a4a-home-tier-bar__popover', { 'can-slide': canSlide } ) }
					onClose={ close }
					onMouseEnter={ keepOpen }
					onMouseLeave={ closeSoon }
				>
					<div ref={ cardRef } tabIndex={ -1 } className="a4a-home-tier-bar__details">
						{ activeStep.details }
					</div>
				</Popover>
			) }
		</div>
	);
}

/**
 * The top of Home: every tier, where the agency is among them, and what the next one takes.
 * A chevron folds it to one line; the choice is remembered. Rejected accounts get their status only.
 */
/**
 * How many steps the track has: one per tier. Joined is the bar's starting point, and the first
 * step (to Approved) is the review.
 */
export const TIER_STEP_COUNT = ALL_TIERS.length;

/** The invitation-only tiers (VIP, Premier) are left off while the agency is still in review. */
const PENDING_MAX_LEVEL = 2;

function getVisibleTiers( stage: TierBarProps[ 'stage' ] ) {
	return stage === 'approved'
		? ALL_TIERS
		: ALL_TIERS.filter( ( item ) => item.level <= PENDING_MAX_LEVEL );
}

/**
 * The step in progress, counting from 0 at the review: the review while pending, then the next tier
 * (or the last, once there's none left).
 */
export function getCurrentStepIndex( stage: TierBarProps[ 'stage' ], tierId?: AgencyTierType ) {
	if ( stage !== 'approved' ) {
		return 0;
	}
	return Math.min( TIER_STEP_COUNT - 1, 1 + ( getCurrentAgencyTier( tierId )?.level ?? 0 ) );
}

/**
 * How many steps have shrunk to stubs: everything before the agency's own tier once it's
 * approved, since those are done and no longer worth the room. None while under review.
 */
export function getCollapsedCount( stage: TierBarProps[ 'stage' ], tierId?: AgencyTierType ) {
	return stage === 'approved' ? ( getCurrentAgencyTier( tierId )?.level ?? 0 ) : 0;
}

/** The step in progress gets this many shares of the width, so its marker and value fit. */
const IN_PROGRESS_WEIGHT = 2;
/** The first step carries two labels (Joined and Approved), so it gets a little more too. */
const FIRST_STEP_WEIGHT = 1.5;

function getStepWeight( index: number, wideIndex: number ) {
	if ( index === wideIndex ) {
		return IN_PROGRESS_WEIGHT;
	}
	return index === 0 ? FIRST_STEP_WEIGHT : 1;
}

/** The step the agency is filling toward, once approved; -1 when there's none. */
function getInProgressIndex( stage: TierBarProps[ 'stage' ], tierId?: AgencyTierType ) {
	const tier = getCurrentAgencyTier( tierId );
	if ( stage !== 'approved' || ! tier || tier.level + 1 >= ALL_TIERS.length ) {
		return -1;
	}
	return tier.level + 1;
}

function getGridColumns( collapsed: number, count: number, wideIndex = -1 ) {
	return Array.from( { length: count }, ( _, index ) => {
		if ( index < collapsed ) {
			return `${ COLLAPSED_STEP_PX }px`;
		}
		return `minmax( 0, ${ getStepWeight( index, wideIndex ) }fr )`;
	} ).join( ' ' );
}

/**
 * Where the middle of the step in progress sits across the track, as a CSS length. Steps are
 * equal columns, except that tiers already behind the agency shrink to stubs.
 */
export function getStepCenter( stage: TierBarProps[ 'stage' ], tierId?: AgencyTierType ) {
	const index = getCurrentStepIndex( stage, tierId );
	const collapsed = Math.min( getCollapsedCount( stage, tierId ), index );
	const count = getVisibleTiers( stage ).length;
	const wideIndex = getInProgressIndex( stage, tierId );
	const weight = ( i: number ) => getStepWeight( i, wideIndex );
	let units = 0;
	let unitsBefore = 0;
	for ( let i = collapsed; i < count; i++ ) {
		units += weight( i );
		if ( i < index ) {
			unitsBefore += weight( i );
		}
	}
	const seams = ( count - 1 ) * SEAM_PX;
	const before = collapsed * ( COLLAPSED_STEP_PX + SEAM_PX ) + ( index - collapsed ) * SEAM_PX;
	const share = ( unitsBefore + weight( index ) / 2 ) / units;
	return `calc( ${ before }px + ( 100% - ${ collapsed * COLLAPSED_STEP_PX + seams }px ) * ${ share } )`;
}

export default function TierBar( {
	stage,
	tierId,
	influencedRevenue,
	contactSupport,
	createdAt,
	recordTracksEvent,
}: TierBarProps ) {
	const locale = useLocale();
	const parsedJoined = createdAt ? new Date( createdAt ) : undefined;
	const joinedDate =
		parsedJoined && ! isNaN( parsedJoined.getTime() )
			? formatDate( parsedJoined, locale )
			: undefined;
	const isWide = useViewportMatch( 'medium' );
	const collapsedCount = getCollapsedCount( stage, tierId );

	const tier = getCurrentAgencyTier( tierId );
	const isApproved = stage === 'approved' && !! tier;
	const currentLevel = isApproved && tier ? tier.level : -1;
	const progress =
		isApproved && tier ? getInfluencedRevenueProgress( tier, influencedRevenue ) : null;
	const nextTier = ALL_TIERS.find( ( item ) => item.level === currentLevel + 1 );

	let toGo: string = __( 'In review' );
	if ( isApproved && nextTier ) {
		const remaining = Math.max( 0, TARGET_INFLUENCED_REVENUE[ nextTier.id ] - influencedRevenue );
		toGo = sprintf(
			/* translators: %s is an amount, e.g. $1,200 */
			__( '%s to go' ),
			formatAmount( remaining )
		);
	}

	if ( stage === 'rejected' ) {
		return (
			<Notice
				variant="error"
				title={ __( 'Not approved' ) }
				actions={
					typeof contactSupport === 'function' ? (
						<NoticeActionButton variant="outline" onClick={ contactSupport }>
							{ __( 'Contact support' ) }
						</NoticeActionButton>
					) : (
						contactSupport && (
							<NoticeActionLink href={ contactSupport }>
								{ __( 'Contact support' ) }
							</NoticeActionLink>
						)
					)
				}
			>
				{ __( 'We have not approved your application for the Automattic for Agencies program.' ) }
			</Notice>
		);
	}

	const getStatus = ( item: TierItem ): TierStatus => {
		if ( item.level <= currentLevel ) {
			return 'unlocked';
		}
		return item.level === currentLevel + 1 ? 'next' : 'locked';
	};
	const getFill = ( item: TierItem ) => {
		const status = getStatus( item );
		if ( status === 'unlocked' ) {
			return 100;
		}
		return status === 'next' && progress ? progress.value : 0;
	};

	// Phones: the same steps as a plain bar; there's no room for names and values.
	if ( ! isWide ) {
		const inProgressIndex =
			stage === 'approved' && nextTier ? getCurrentStepIndex( stage, tierId ) : -1;
		return (
			<div
				className="a4a-home-tier-bar a4a-home-tier-bar__mini"
				style={ {
					gridTemplateColumns: getGridColumns(
						collapsedCount,
						getVisibleTiers( stage ).length,
						getInProgressIndex( stage, tierId )
					),
				} }
				aria-hidden="true"
			>
				{ getVisibleTiers( stage )
					.map( getFill )
					.map( ( value, index ) => (
						<Progress.Root
							key={ index }
							className={ clsx( 'a4a-home-tier-bar__segment-progress', {
								'is-next': index === inProgressIndex,
								'is-waiting': stage === 'pending' && index === 0,
								'is-complete': value >= 100,
							} ) }
							value={ value }
						>
							<Progress.Track className="a4a-home-tier-bar__track-bar">
								<Progress.Indicator color={ PROGRESS_COLOR } />
							</Progress.Track>
						</Progress.Root>
					) ) }
			</div>
		);
	}

	return (
		<div className="a4a-home-tier-bar">
			<TierTrack
				steps={ getVisibleTiers( stage ).map( ( item ) => {
					// The first step is the review: Joined at its start, Approved at its end.
					const isReview = item.level === 0;
					return {
						id: item.id,
						// Review is a wait, not progress: an empty stretch that ends at "In review" until
						// the agency is approved, when it becomes Approved like any other tier.
						label: isReview && stage === 'pending' ? __( 'In review' ) : getShortName( item ),
						value:
							isReview && stage === 'pending'
								? ''
								: getStatusLabel( item, getStatus( item ), toGo ),
						fill: getFill( item ),
						isUnlocked: item.level > 0 && getStatus( item ) === 'unlocked',
						isNext: getStatus( item ) === 'next' && ! ( isReview && stage === 'pending' ),
						isWaiting: isReview && stage === 'pending',
						marker:
							isApproved && getStatus( item ) === 'next' && ! isReview
								? formatAmount( influencedRevenue )
								: undefined,
						ariaLabel: item.name,
						details:
							isReview && stage === 'pending' ? (
								<ReviewDetails isPending contactSupport={ contactSupport } />
							) : (
								<TierDetails tier={ item } status={ getStatus( item ) } />
							),
						start: isReview ? { label: __( 'Joined' ), value: joinedDate } : undefined,
						isCollapsed: item.level < collapsedCount,
					};
				} ) }
				gridColumns={ getGridColumns(
					collapsedCount,
					getVisibleTiers( stage ).length,
					getInProgressIndex( stage, tierId )
				) }
				recordTracksEvent={ recordTracksEvent }
			/>
		</div>
	);
}
