/* eslint-disable no-restricted-imports */
import { useGetHistoryChats } from '@automattic/help-center/src/hooks/use-get-history-chats';
import { useHasEnTranslation } from '@automattic/i18n-utils';
import { isPlansPresalesExperience } from '@automattic/odie-client/src/constants';
import { useCurrentSupportInteraction } from '@automattic/odie-client/src/data/use-current-support-interaction';
import { useLoadedPost } from '@automattic/support-articles';
import {
	CardHeader,
	Button,
	Flex,
	__experimentalHStack as HStack,
	DropdownMenu,
	MenuGroup,
	MenuItem,
	VisuallyHidden,
} from '@wordpress/components';
import { useSelect, useDispatch } from '@wordpress/data';
import { useMemo } from '@wordpress/element';
import {
	lineSolid,
	moreVertical,
	close,
	chevronUp,
	Icon,
	comment,
	bell,
	backup,
	external,
	fullscreen,
	fullscreenExit,
} from '@wordpress/icons';
import { useI18n } from '@wordpress/react-i18n';
import clsx from 'clsx';
import { useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { useFeatureConfig, useHelpCenterContext } from '../contexts/HelpCenterContext';
import { useHelpCenterTracksEvent } from '../hooks/use-help-center-tracks-event';
import { HELP_CENTER_STORE } from '../stores';
import { BackButton } from './back-button';
import { ZendeskStagingBadge } from './help-center-zendesk-staging-badge';
import type { Header } from '../types';
import type { HelpCenterSelect } from '@automattic/data-stores';

import './help-center-header.scss';

const MutedBellIcon = () => (
	<div style={ { position: 'relative', display: 'inline-block' } }>
		<Icon icon={ bell } width={ 24 } height={ 24 } />
		<svg
			style={ { position: 'absolute', top: 0, left: 0 } }
			xmlns="http://www.w3.org/2000/svg"
			width="24"
			height="24"
			viewBox="0 0 24 24"
			fill="none"
		>
			<path d="M2 22L22 2" stroke="#757575" strokeWidth="1.5" />
		</svg>
	</div>
);

const EllipsisMenu = ( { canMinimize = true }: { canMinimize?: boolean } ) => {
	const { __ } = useI18n();
	const navigate = useNavigate();
	const { recentConversations } = useGetHistoryChats();
	const { currentUser } = useHelpCenterContext();
	const recordTracksEvent = useHelpCenterTracksEvent();
	const isLoggedIn = !! currentUser?.ID;
	const { areSoundNotificationsEnabled } = useSelect( ( select ) => {
		const helpCenterSelect: HelpCenterSelect = select( HELP_CENTER_STORE );
		return {
			areSoundNotificationsEnabled: helpCenterSelect.getAreSoundNotificationsEnabled(),
		};
	}, [] );
	const { setAreSoundNotificationsEnabled, setIsMinimized } = useDispatch( HELP_CENTER_STORE );

	const clearChat = async () => {
		recordTracksEvent( 'calypso_inlinehelp_clear_conversation' );
		navigate( '/odie' );
	};

	const handleViewChats = () => {
		recordTracksEvent( 'calypso_inlinehelp_view_open_chats_menu', {
			total_number_of_conversations: recentConversations.length,
		} );
		navigate( '/chat-history' );
	};

	const toggleSoundNotifications = ( event: React.MouseEvent< HTMLButtonElement > ) => {
		event.stopPropagation();
		setAreSoundNotificationsEnabled( ! areSoundNotificationsEnabled );
	};

	return (
		<DropdownMenu
			icon={ moreVertical }
			label={ __( 'Help Center Options', __i18n_text_domain__ ) }
			// Render inside the panel node so the menu stacks with the panel and stays in its focus trap
			popoverProps={ { inline: true } }
		>
			{ ( { onClose } ) => (
				<>
					{ canMinimize && (
						<MenuGroup>
							<MenuItem
								icon={ lineSolid }
								iconPosition="left"
								onClick={ () => {
									setIsMinimized( true );
									onClose();
								} }
							>
								{ __( 'Minimize', __i18n_text_domain__ ) }
							</MenuItem>
						</MenuGroup>
					) }
					<MenuGroup>
						<MenuItem
							icon={ comment }
							iconPosition="left"
							onClick={ () => {
								clearChat();
								onClose();
							} }
						>
							{ __( 'New chat', __i18n_text_domain__ ) }
						</MenuItem>
						<MenuItem
							icon={ backup }
							iconPosition="left"
							onClick={ () => {
								handleViewChats();
								onClose();
							} }
						>
							{ __( 'Support history', __i18n_text_domain__ ) }
						</MenuItem>
					</MenuGroup>
					{ isLoggedIn && (
						<MenuGroup>
							<MenuItem
								icon={ areSoundNotificationsEnabled ? <MutedBellIcon /> : bell }
								iconPosition="left"
								onClick={ ( e: React.MouseEvent< HTMLButtonElement > ) => {
									toggleSoundNotifications( e );
									onClose();
								} }
							>
								{ areSoundNotificationsEnabled
									? __( 'Turn off sound notifications', __i18n_text_domain__ )
									: __( 'Turn on sound notifications', __i18n_text_domain__ ) }
							</MenuItem>
						</MenuGroup>
					) }
				</>
			) }
		</DropdownMenu>
	);
};

const useHeaderText = () => {
	const { __ } = useI18n();
	const { pathname, search } = useLocation();
	const { data: currentSupportInteraction } = useCurrentSupportInteraction();
	const { launcherContext } = useHelpCenterContext();
	const hasEnTranslation = useHasEnTranslation();

	const isConversationWithZendesk = currentSupportInteraction?.events.some(
		( event ) => event.event_source === 'zendesk'
	);
	// A chat that goes straight to a person is the support team's from the start, even before its
	// Zendesk conversation exists. Once that's being created, `direct-zd-chat` replaces `provider`.
	const params = new URLSearchParams( search );
	const isDirectChat = params.get( 'provider' ) === 'zendesk' || params.has( 'direct-zd-chat' );
	// Same gate as the greeting, plus the title's own translation so a locale
	// never shows an English title over a localized panel.
	const isPlansPresales =
		isPlansPresalesExperience( launcherContext, hasEnTranslation ) &&
		hasEnTranslation( 'Plans Assistant', undefined, __i18n_text_domain__ );

	return useMemo( () => {
		switch ( pathname ) {
			case '/':
				return __( 'Help Center', __i18n_text_domain__ );
			case '/inline-chat':
				return __( 'Live Chat', __i18n_text_domain__ );
			case '/contact-form':
				return __( 'Send us an email', __i18n_text_domain__ );
			case '/post':
			case '/post/':
				return __( 'Support guide', __i18n_text_domain__ );
			case '/success':
				return __( 'Message Submitted', __i18n_text_domain__ );
			case '/odie':
				if ( isConversationWithZendesk || isDirectChat ) {
					return __( 'Support Team', __i18n_text_domain__ );
				}
				return isPlansPresales
					? __( 'Plans Assistant', __i18n_text_domain__ )
					: __( 'Support Assistant', __i18n_text_domain__ );
			case '/chat-history':
				return __( 'Support history', __i18n_text_domain__ );
			case '/support-guides':
				return __( 'Support guides', __i18n_text_domain__ );
			default:
				return __( 'Help Center', __i18n_text_domain__ );
		}
	}, [ __, isConversationWithZendesk, isDirectChat, isPlansPresales, pathname ] );
};

const HeaderText = ( { isHidden = false }: { isHidden?: boolean } ) => {
	const headerText = useHeaderText();
	const { unreadCount, isMinimized } = useSelect( ( select ) => {
		return {
			unreadCount: ( select( HELP_CENTER_STORE ) as HelpCenterSelect ).getUnreadCount(),
			isMinimized: ( select( HELP_CENTER_STORE ) as HelpCenterSelect ).getIsMinimized(),
		};
	}, [] );

	const formattedUnreadCount = unreadCount > 9 ? '9+' : unreadCount;

	return (
		<span id="header-text" role="presentation" className="help-center-header__text">
			{ isHidden ? <VisuallyHidden as="span">{ headerText }</VisuallyHidden> : headerText }
			{ unreadCount > 0 && isMinimized && (
				<span className="help-center-header__unread-count">{ formattedUnreadCount }</span>
			) }
		</span>
	);
};

const GuideControls = ( {
	isGuideExpanded,
	onToggleGuideExpanded,
}: Pick< Header, 'isGuideExpanded' | 'onToggleGuideExpanded' > ) => {
	const { __ } = useI18n();
	const [ searchParams ] = useSearchParams();
	const { article } = useFeatureConfig();
	// The loaded guide's own address, not the route's `link`, which can hold anything.
	const pageUrl = useLoadedPost( searchParams.get( 'link' ) ?? '' )?.URL;

	return (
		<>
			{ article.openPageInHeader && pageUrl && (
				<Button
					label={ __( 'Open support page in a new tab', __i18n_text_domain__ ) }
					icon={ external }
					href={ pageUrl }
					target="_blank"
					rel="noopener noreferrer"
				/>
			) }
			{ article.expandable && onToggleGuideExpanded && (
				<Button
					label={
						isGuideExpanded
							? __( 'Shrink window', __i18n_text_domain__ )
							: __( 'Expand window', __i18n_text_domain__ )
					}
					icon={ isGuideExpanded ? fullscreenExit : fullscreen }
					onClick={ onToggleGuideExpanded }
				/>
			) }
		</>
	);
};

const HelpCenterHeader = ( {
	onDismiss,
	hasPanelControls = true,
	isGuideExpanded,
	onToggleGuideExpanded,
}: Header ) => {
	const { __ } = useI18n();
	const location = useLocation();
	const { setIsMinimized } = useDispatch( HELP_CENTER_STORE );

	const unreadCount = useSelect(
		( select ) => ( select( HELP_CENTER_STORE ) as HelpCenterSelect ).getUnreadCount(),
		[]
	);

	const { pathname } = useLocation();
	const { helpCenterOptions, isMinimized } = useSelect( ( select ) => {
		const store = select( HELP_CENTER_STORE ) as HelpCenterSelect;
		return {
			helpCenterOptions: store.getHelpCenterOptions(),
			isMinimized: store.getIsMinimized(),
		};
	}, [] );

	const featureConfig = useFeatureConfig();

	const classNames = clsx(
		'help-center__container-header',
		location?.pathname?.replace( /^\//, '' ),
		{
			'has-unread': unreadCount > 0 && isMinimized,
		}
	);

	const isOdieRoute = pathname.startsWith( '/odie' );
	const userAskingSupport = isOdieRoute || pathname.startsWith( '/contact-form' );
	const isHelpCenterHome = pathname === '/';
	const isGuide = /^\/post\/?$/.test( pathname );
	// Show the back button if it's not the help center home page and:
	// - it's a chat and the hideBackButton option is not set
	// - it's not a chat
	const shouldShowBackButton =
		! isHelpCenterHome &&
		( ( userAskingSupport && ! helpCenterOptions?.hideBackButton ) || ! userAskingSupport );

	if ( isMinimized ) {
		return (
			<button
				name={ __( 'Maximize Help Center', __i18n_text_domain__ ) }
				className={ classNames }
				onClick={ () => setIsMinimized( false ) }
				aria-label={ __( 'Maximize Help Center', __i18n_text_domain__ ) }
			>
				<HStack alignment="center" justify="space-between" spacing={ 5 }>
					<HStack justify="flex-start">
						<HeaderText />
						{ isOdieRoute && <ZendeskStagingBadge /> }
					</HStack>
					<Icon icon={ chevronUp } />
				</HStack>
			</button>
		);
	}

	return (
		<CardHeader className={ classNames }>
			<Flex>
				{ shouldShowBackButton ? <BackButton /> : null }
				<HeaderText isHidden={ isGuide && ! featureConfig.article.headerTitle } />
				{ isOdieRoute && <ZendeskStagingBadge /> }
				{ isGuide && (
					<GuideControls
						isGuideExpanded={ isGuideExpanded }
						onToggleGuideExpanded={ onToggleGuideExpanded }
					/>
				) }
				{ featureConfig.header.ellipsisMenu && <EllipsisMenu canMinimize={ hasPanelControls } /> }
				{ ! featureConfig.header.ellipsisMenu && hasPanelControls && (
					<Button
						label={ __( 'Minimize Help Center', __i18n_text_domain__ ) }
						tooltipPosition="top left"
						icon={ lineSolid }
						onClick={ () => setIsMinimized( true ) }
					/>
				) }

				{ hasPanelControls && (
					<Button
						className="help-center-header__close"
						label={ __( 'Close Help Center', __i18n_text_domain__ ) }
						tooltipPosition="top left"
						icon={ close }
						onClick={ onDismiss }
					/>
				) }
			</Flex>
		</CardHeader>
	);
};

export default HelpCenterHeader;
