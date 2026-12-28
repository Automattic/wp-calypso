import { HelpCenterSelect } from '@automattic/data-stores';
import { Button, CardFooter } from '@wordpress/components';
import { useDispatch, useSelect } from '@wordpress/data';
import { useI18n } from '@wordpress/react-i18n';
import clsx from 'clsx';
import { Route, Routes, useNavigate } from 'react-router-dom';
import { useFeatureConfig, useHelpCenterContext } from '../contexts/HelpCenterContext';
import { useSiteConnectionHealth } from '../data/use-site-connection-health';
import { useSupportStatus } from '../data/use-support-status';
import { useChatStatus, useGetHistoryChats, useStillNeedHelpURL } from '../hooks';
import { useHelpCenterTracksEvent } from '../hooks/use-help-center-tracks-event';
import { HELP_CENTER_STORE } from '../stores';
import { getChatLinkFromConversation } from './utils';

import './help-center-footer.scss';

export const HelpCenterContactButton = () => {
	const { __ } = useI18n();
	const { url } = useStillNeedHelpURL();
	const { sectionName, site } = useHelpCenterContext();
	const navigate = useNavigate();
	const { setMessage, setNewMessagingChat } = useDispatch( HELP_CENTER_STORE );
	const isOdieRoute = url === '/odie';
	const { isEligibleForChat } = useChatStatus();
	const { isLoading: isLoadingSupportStatus } = useSupportStatus();
	const { isSiteUnreachable, isLoading: isCheckingConnectionHealth } = useSiteConnectionHealth(
		isOdieRoute && isEligibleForChat
	);
	const searchQuery = useSelect(
		( select ) => ( select( HELP_CENTER_STORE ) as HelpCenterSelect ).getMessage(),
		[]
	);
	const { recentConversations } = useGetHistoryChats();
	const recordTracksEvent = useHelpCenterTracksEvent();

	const openRecentConversation = recentConversations.find(
		( conversation ) => conversation.metadata?.status === 'open'
	);

	const showContactHumanButton = isOdieRoute && isEligibleForChat && isSiteUnreachable;
	const isResolvingHumanRoute =
		isOdieRoute && ( isLoadingSupportStatus || isCheckingConnectionHealth );
	// "Get help" resumes the open chat, so offer a way to start over without the ellipsis menu.
	const showNewChatButton = isOdieRoute && !! openRecentConversation && ! showContactHumanButton;

	const handleContactHumanClick = () => {
		recordTracksEvent( 'calypso_inlinehelp_morehelp_click', {
			force_site_id: true,
			location: 'help-center',
			section: sectionName,
			button_type: 'human',
		} );

		setNewMessagingChat( {
			initialMessage: searchQuery || '',
			section: sectionName,
			siteUrl: site?.URL,
			siteId: site?.ID ? String( site.ID ) : undefined,
		} );
		setMessage( '' );
	};

	const handleClick = () => {
		recordTracksEvent( 'calypso_inlinehelp_morehelp_click', {
			force_site_id: true,
			location: 'help-center',
			section: sectionName,
			button_type: 'ai',
		} );

		if ( url === '/odie' && openRecentConversation ) {
			navigate( getChatLinkFromConversation( openRecentConversation ) );
		} else {
			navigate(
				url === '/odie' && searchQuery ? `/odie?query=${ encodeURIComponent( searchQuery ) }` : url
			);
		}

		setMessage( '' );
	};

	const handleNewChatClick = () => {
		recordTracksEvent( 'calypso_inlinehelp_clear_conversation', { source: 'footer' } );
		navigate( '/odie' );
		setMessage( '' );
	};

	return (
		<CardFooter
			className={ clsx( 'help-center__container-footer', {
				'help-center__container-footer--has-new-chat': showNewChatButton,
			} ) }
		>
			{ showNewChatButton && (
				<Button
					onClick={ handleNewChatClick }
					variant="secondary"
					className="button help-center-contact-page__button help-center-contact-page__button--new-chat"
					__next40pxDefaultSize
				>
					{ __( 'New chat', __i18n_text_domain__ ) }
				</Button>
			) }
			{ showContactHumanButton ? (
				<Button
					onClick={ handleContactHumanClick }
					variant="secondary"
					className="button help-center-contact-page__button"
					__next40pxDefaultSize
				>
					{ __( 'Contact a Happiness Engineer', __i18n_text_domain__ ) }
				</Button>
			) : (
				<Button
					onClick={ handleClick }
					variant="secondary"
					className="button help-center-contact-page__button"
					disabled={ isResolvingHumanRoute }
					accessibleWhenDisabled
					__next40pxDefaultSize
				>
					{ __( 'Get help', __i18n_text_domain__ ) }
				</Button>
			) }
		</CardFooter>
	);
};

const HelpCenterFooter: React.FC = () => {
	const featureConfig = useFeatureConfig();

	return (
		<>
			<Routes>
				<Route path="/" element={ <HelpCenterContactButton /> } />
				{ featureConfig.article.contactButton && (
					<Route path="/post" element={ <HelpCenterContactButton /> } />
				) }
				<Route path="/chat-history" element={ <HelpCenterContactButton /> } />
				<Route path="/support-guides" element={ <HelpCenterContactButton /> } />
				<Route path="*" element={ null } />
			</Routes>
		</>
	);
};

export default HelpCenterFooter;
