import { agencyTeamInvitesQuery, agencyTeamMembersQuery } from '@automattic/api-queries';
import { useQuery } from '@tanstack/react-query';
import { Button, Modal, ToggleControl, Tooltip } from '@wordpress/components';
import { __, sprintf } from '@wordpress/i18n';
import { Icon, plus } from '@wordpress/icons';
import { useState } from 'react';
import pressableMark from 'calypso/assets/images/a8c-for-agencies/product-logos/pressable.svg';
import wooMark from 'calypso/assets/images/a8c-for-agencies/product-logos/woo.svg';
import wordpressMark from 'calypso/assets/images/a8c-for-agencies/product-logos/wordpress.svg';
import { useAuth } from '../../../app/auth';
import PageDots from '../../../components/page-dots';
import RouterLink from '../../../components/router-link';
import RouterLinkButton from '../../../components/router-link-button';
import { usePrototypeOverrides } from '../../components/prototype-controls/use-prototype-overrides';
import McpConnectAgent from '../../resources/mcp/connect-agent-content';
import { useMcpSettings } from '../../resources/mcp/use-mcp-settings';
import AddNewSiteModals from '../../sites/add-new-site/add-new-site-modals';
import InviteTeamMemberModal from '../../team/invite-team-member-modal';
import { SetupCard } from './setup-card';
import type { AddNewSiteModal } from '../../sites/add-new-site/add-new-site-modals';
import type { RecordTracksEvent } from '../../tiers/types';
import type { TeamMember } from '@automattic/api-core';
import type { ReactNode } from 'react';

type OnItemClick = ( id: string ) => void;

/** A text link in a card's title row. */
function TitleLink( {
	to,
	onClick,
	children,
}: {
	to: string;
	onClick?: () => void;
	children: ReactNode;
} ) {
	return (
		<RouterLink className="a4a-home-setup-card__link" to={ to } onClick={ onClick }>
			{ children }
		</RouterLink>
	);
}

/** The dashed + circle every add control starts with. */
function AddMark() {
	return (
		<span className="a4a-home-setup-add__mark" aria-hidden="true">
			<Icon icon={ plus } size={ 24 } />
		</span>
	);
}

/** The dashed + with a label, opening the Add new site menu. */
export function AddSitesButton( { label, onClick }: { label: string; onClick?: () => void } ) {
	const [ modal, setModal ] = useState< AddNewSiteModal >( null );
	return (
		<>
			<button
				type="button"
				className="a4a-home-setup-add"
				onClick={ () => {
					onClick?.();
					setModal( 'menu' );
				} }
			>
				<AddMark />
				<span>{ label }</span>
			</button>
			<AddNewSiteModals active={ modal } onChange={ setModal } />
		</>
	);
}

/** Stores for agencies that build them, sites for everyone else: opens the Add new site menu. */
export function ConnectSitesCard( {
	isStores,
	onItemClick,
}: {
	isStores?: boolean;
	onItemClick?: OnItemClick;
} ) {
	return (
		<SetupCard
			title={ isStores ? __( 'Connect your client stores' ) : __( 'Connect your client sites' ) }
			control={
				<AddSitesButton
					label={ isStores ? __( 'Add stores' ) : __( 'Add sites' ) }
					onClick={ () =>
						onItemClick?.( isStores ? 'setup-connect-stores' : 'setup-connect-sites' )
					}
				/>
			}
		>
			{ isStores
				? __( 'Stores already on WooPayments earn too, if you connect them within 30 days.' )
				: __( 'See backups, security and uptime for every client site in one list.' ) }
		</SetupCard>
	);
}

interface Slide {
	id: string;
	mark: string;
	title: string;
	detail: string;
	to: string;
	search?: Record< string, string >;
}

/** Three things to buy or refer, one at a time, with "See all" for the whole Marketplace. */
export function MarketplaceCard( {
	isRecurring,
	marketplaceHref,
	onItemClick,
}: {
	/** Agencies after recurring revenue hear what they'd earn, not what they'd save. */
	isRecurring?: boolean;
	marketplaceHref: string;
	onItemClick?: OnItemClick;
} ) {
	const [ current, setCurrent ] = useState( 0 );
	const slides: Slide[] = [
		{
			id: 'pressable',
			mark: pressableMark,
			title: __( 'Pressable hosting' ),
			detail: __( 'Earn 20% on referrals' ),
			to: '/marketplace/hosting/pressable',
		},
		{
			id: 'wpcom',
			mark: wordpressMark,
			title: __( 'WordPress.com hosting' ),
			detail: __( 'From $8.50 a site' ),
			to: '/marketplace/hosting/wpcom',
		},
		{
			id: 'woo',
			mark: wooMark,
			title: __( 'Woo extensions' ),
			detail: __( 'Earn 50% on every renewal' ),
			to: '/marketplace/products',
			search: { category: 'woocommerce' },
		},
	];
	const slide = slides[ current ];

	return (
		<SetupCard
			title={ __( 'Browse the Marketplace' ) }
			action={
				<TitleLink to={ marketplaceHref } onClick={ () => onItemClick?.( 'setup-marketplace' ) }>
					{ __( 'See all' ) }
				</TitleLink>
			}
			control={
				<div className="a4a-home-setup-slides">
					<RouterLink
						className="a4a-home-setup-slides__slide"
						to={ slide.to }
						search={ slide.search }
						onClick={ () => onItemClick?.( `setup-marketplace-${ slide.id }` ) }
					>
						<img className="a4a-home-setup-slides__mark" src={ slide.mark } alt="" />
						<span className="a4a-home-setup-slides__text">
							<span className="a4a-home-setup-slides__title">{ slide.title }</span>
							<span className="a4a-home-setup-slides__detail">{ slide.detail }</span>
						</span>
					</RouterLink>
					<PageDots
						className="a4a-home-setup-slides__dots"
						count={ slides.length }
						current={ current }
						onChange={ setCurrent }
						label={ __( 'Marketplace products' ) }
						getDotLabel={ ( index ) => slides[ index ].title }
					/>
				</div>
			}
		>
			{ isRecurring
				? __( 'See what you could refer, and what you’d earn.' )
				: __( 'See agency prices on 60+ products and hosting.' ) }
		</SetupCard>
	);
}

/** The directory profile: start it, or wait while it's reviewed. */
export function DirectoryProfileCard( {
	isInReview,
	href,
	onItemClick,
}: {
	isInReview?: boolean;
	href: string;
	onItemClick?: OnItemClick;
} ) {
	const track = () => onItemClick?.( 'setup-directory-profile' );
	if ( isInReview ) {
		return (
			<SetupCard
				title={ __( 'Directory profile in review' ) }
				isWaiting
				control={
					<TitleLink to={ href } onClick={ track }>
						{ __( 'See your profile' ) }
					</TitleLink>
				}
			>
				{ __( 'We’re checking it now. You’ll be listed the day you reach Agency Partner.' ) }
			</SetupCard>
		);
	}
	return (
		<SetupCard
			title={ __( 'Set up your directory profile' ) }
			control={
				<RouterLinkButton variant="secondary" size="compact" to={ href } onClick={ track }>
					{ __( 'Start your profile' ) }
				</RouterLinkButton>
			}
		>
			{ __( 'Get it reviewed now, so you’re listed the day you reach Agency Partner.' ) }
		</SetupCard>
	);
}

/**
 * The agency's MCP switch, the same setting as the AI screen. Turning it on, or "Set up" once
 * it's on, opens the steps for connecting an AI assistant.
 */
export function AiCard( {
	aiHref,
	onItemClick,
	recordTracksEvent,
}: {
	aiHref: string;
	onItemClick?: OnItemClick;
	recordTracksEvent?: RecordTracksEvent;
} ) {
	const { settings, isLoading, isSaving, save } = useMcpSettings();
	const [ isConnecting, setIsConnecting ] = useState( false );
	// The switch moves as soon as it's pressed, not when the save comes back.
	const [ wantsOn, setWantsOn ] = useState< boolean >();
	// Development only: the prototype controls can show the switch on or off.
	const sampleMcp = usePrototypeOverrides().mcp;
	const isOn = wantsOn ?? ( sampleMcp ? sampleMcp === 'on' : !! settings?.enabled );

	return (
		<SetupCard
			title={ __( 'Connect your AI tools' ) }
			action={
				isOn && (
					<TitleLink to={ aiHref } onClick={ () => onItemClick?.( 'setup-ai-settings' ) }>
						{ __( 'Settings' ) }
					</TitleLink>
				)
			}
			control={
				<div className="a4a-home-setup-ai">
					<ToggleControl
						__nextHasNoMarginBottom
						checked={ isOn }
						disabled={ isLoading || isSaving }
						label={ __( 'Enable MCP access' ) }
						onChange={ ( next ) => {
							onItemClick?.( next ? 'setup-ai-on' : 'setup-ai-off' );
							setWantsOn( next );
							setIsConnecting( next );
							save(
								{ enabled: next },
								{
									// The save failed: put the switch back and close the steps.
									onError: () => {
										setWantsOn( undefined );
										setIsConnecting( false );
									},
								}
							);
						} }
					/>
					{ isOn && (
						<Button
							variant="link"
							className="a4a-home-setup-ai__set-up"
							onClick={ () => {
								onItemClick?.( 'setup-ai-connect' );
								setIsConnecting( true );
							} }
						>
							{ __( 'Set up' ) }
						</Button>
					) }
					{ isConnecting && (
						<Modal
							title={ __( 'Connect external AI assistant' ) }
							onRequestClose={ () => setIsConnecting( false ) }
							size="medium"
						>
							<McpConnectAgent isFlat recordTracksEvent={ recordTracksEvent } />
						</Modal>
					) }
				</div>
			}
		>
			{ __(
				'Connect your AI assistant to your account and client sites, and choose what it can do.'
			) }
		</SetupCard>
	);
}

/** Who's on the team so far, invites included, then a + that opens the invite modal. */
export function TeamCard( {
	agencyId,
	teamHref,
	canInvite,
	onItemClick,
}: {
	agencyId: number;
	teamHref: string;
	/** Only people who can send invites get the +. */
	canInvite: boolean;
	onItemClick?: OnItemClick;
} ) {
	const [ isInviting, setIsInviting ] = useState( false );
	const { user } = useAuth();
	const { data: members = [] } = useQuery( agencyTeamMembersQuery( agencyId ) );
	const { data: invites = [] } = useQuery( agencyTeamInvitesQuery( agencyId ) );
	// Until the team list loads, or if it can't, the team is you.
	const you: TeamMember = {
		id: user.ID,
		email: user.email,
		displayName: user.display_name,
		avatar: user.avatar_URL,
		status: 'active',
	};
	// Development only: a sample invite from the prototype controls.
	const sampleInvite: TeamMember[] =
		usePrototypeOverrides().invite === 'sent'
			? [ { id: -1, email: 'jess@webdevstudios.com', status: 'pending' } ]
			: [];
	const people = [
		...( members.length ? members : [ you ] ),
		...invites.filter( ( invite ) => invite.status === 'pending' ),
		...sampleInvite,
	];
	const inviteLabel = __( 'Invite a teammate' );

	return (
		<SetupCard
			title={ __( 'Invite your team' ) }
			action={
				<TitleLink to={ teamHref } onClick={ () => onItemClick?.( 'setup-team-manage' ) }>
					{ __( 'Manage team' ) }
				</TitleLink>
			}
			control={
				<div className="a4a-home-setup-team">
					<ul className="a4a-home-setup-team__people">
						{ people.slice( 0, 4 ).map( ( person ) => {
							const name = person.displayName || person.email;
							const label =
								person.status === 'pending'
									? sprintf(
											/* translators: %s: an email address or WordPress.com username */
											__( '%s (invited)' ),
											name
										)
									: name;
							return (
								<li key={ `${ person.status }-${ person.id }` } title={ label }>
									{ person.avatar ? (
										<img
											className="a4a-home-setup-team__avatar"
											src={ person.avatar }
											alt={ label }
										/>
									) : (
										<span
											className="a4a-home-setup-team__avatar is-initial"
											role="img"
											aria-label={ label }
										>
											{ name.charAt( 0 ).toUpperCase() }
										</span>
									) }
								</li>
							);
						} ) }
					</ul>
					{ canInvite && (
						<Tooltip text={ inviteLabel }>
							<button
								type="button"
								className="a4a-home-setup-add"
								aria-label={ inviteLabel }
								onClick={ () => {
									onItemClick?.( 'setup-team-invite' );
									setIsInviting( true );
								} }
							>
								<AddMark />
							</button>
						</Tooltip>
					) }
					{ isInviting && (
						<InviteTeamMemberModal
							agencyId={ agencyId }
							onClose={ () => setIsInviting( false ) }
							onSent={ () => setIsInviting( false ) }
						/>
					) }
				</div>
			}
		>
			{ __( 'Give the people who look after your client sites their own sign-in to your agency.' ) }
		</SetupCard>
	);
}
