import { recordTracksEvent, withSiteContext } from '@automattic/calypso-analytics';
import { useSelect } from '@wordpress/data';
import { createContext, useCallback, useContext, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
	HELP_CENTER_STORE,
	ODIE_CALL_AN_HE_BOT_SLUG,
	ODIE_DEFAULT_BOT_SLUG_LEGACY,
	ODIE_NEW_INTERACTIONS_BOT_SLUG,
	ODIE_NEW_LOGGED_OUT_INTERACTIONS_BOT_SLUG,
} from '../constants';
import { useCurrentSupportInteraction } from '../data/use-current-support-interaction';
import { useGetCombinedChat } from '../hooks';
import { isOdieAllowedBot, getIsRequestingHumanSupport, isCallAnHESampledUser } from '../utils';
import type {
	Chat,
	HumanSupportRequest,
	Message,
	OdieAllowedBots,
	ChatStatus,
	OdieAssistantContextInterface,
	OdieAssistantProviderProps,
} from '../types';
import type { HelpCenterSelect } from '@automattic/data-stores';

const noop = () => {};

export const emptyChat: Chat = {
	odieId: null,
	conversationId: null,
	messages: [],
	wpcomUserId: null,
	provider: 'odie',
	status: 'loading',
};

// Create a default new context
export const OdieAssistantContext = createContext< OdieAssistantContextInterface >( {
	addMessage: noop,
	botName: 'Wapuu',
	newInteractionsBotSlug: ODIE_NEW_INTERACTIONS_BOT_SLUG,
	newLoggedOutInteractionsBotSlug: ODIE_NEW_LOGGED_OUT_INTERACTIONS_BOT_SLUG,
	chat: emptyChat,
	canConnectToZendesk: false,
	isLoadingCanConnectToZendesk: false,
	clearChat: noop,
	currentUser: { display_name: 'Me' },
	experimentVariationName: null,
	hasUserEverEscalatedToHumanSupport: false,
	isLoadingZendeskHistory: false,
	isChatLoaded: false,
	isMinimized: false,
	isUserEligibleForPaidSupport: false,
	hasOpenZendeskChat: false,
	setChat: noop,
	refreshChatInBackground: noop,
	setChatStatus: noop,
	setExperimentVariationName: noop,
	trackEvent: noop,
	forceEmailSupport: false,
	isChatRestricted: false,
	pendingHumanSupportRequest: null,
	setPendingHumanSupportRequest: noop,
	humanSupportInputHint: null,
	setHumanSupportInputHint: noop,
} );

// Custom hook to access the OdieAssistantContext
export const useOdieAssistantContext = () => useContext( OdieAssistantContext );

/**
 * Provider for the Odie Assistant context.
 */
export const OdieAssistantProvider: React.FC< OdieAssistantProviderProps > = ( {
	botName = 'Wapuu assistant',
	newInteractionsBotSlug,
	newLoggedOutInteractionsBotSlug,
	newInteractionsBotVersion,
	isUserEligibleForPaidSupport = true,
	hasOpenZendeskChat = false,
	canConnectToZendesk = false,
	isLoadingCanConnectToZendesk = false,
	selectedSiteId,
	selectedSiteURL,
	userFieldMessage,
	userFieldFlowName,
	zendeskConversationTags,
	zendeskIntegrationKey,
	humanSupportRouting = null,
	externalChatProvider,
	externalChatId,
	version = null,
	currentUser,
	forceEmailSupport = false,
	isChatRestricted = false,
	launcherContext,
	sectionName,
	aiDisclosureLine,
	children,
} ) => {
	const { dynamicNewInteractionsBotSlug, isMinimized, isChatLoaded, checkoutSupportVariation } =
		useSelect(
			( select ) => {
				const store = select( HELP_CENTER_STORE ) as HelpCenterSelect;

				const odieBotNameSlug = isOdieAllowedBot( store.getOdieBotNameSlug() )
					? ( store.getOdieBotNameSlug() as OdieAllowedBots )
					: newInteractionsBotSlug;

				// Chats started on checkout stay on the normal bot, for every user.
				const replacedBotSlug =
					isCallAnHESampledUser( currentUser ) &&
					sectionName !== 'checkout' &&
					odieBotNameSlug === ODIE_NEW_INTERACTIONS_BOT_SLUG
						? ODIE_CALL_AN_HE_BOT_SLUG
						: odieBotNameSlug;

				return {
					dynamicNewInteractionsBotSlug: replacedBotSlug,
					isMinimized: store.getIsMinimized(),
					isChatLoaded: store.getIsChatLoaded(),
					checkoutSupportVariation: store.getCheckoutSupportVariation(),
				};
			},
			[ newInteractionsBotSlug, currentUser, sectionName ]
		);

	const navigate = useNavigate();

	const [ experimentVariationName, setExperimentVariationName ] = useState<
		string | null | undefined
	>( null );

	/**
	 * The main chat thread.
	 * This is where we manage the state of the chat.
	 */
	const { mainChatState, setMainChatState, refreshChatInBackground, isLoadingZendeskHistory } =
		useGetCombinedChat(
			( isUserEligibleForPaidSupport || hasOpenZendeskChat ) && canConnectToZendesk,
			isLoadingCanConnectToZendesk
		);

	/**
	 * Has the user ever escalated to get human support?
	 */
	const hasUserEverEscalatedToHumanSupport = mainChatState?.messages.some( ( message ) =>
		getIsRequestingHumanSupport( message )
	);

	// The bot an event belongs to: the chat's own once there is one, since the bot for new chats
	// can differ from it (a store override, or the user being sampled for a pilot).
	const { data: currentSupportInteraction } = useCurrentSupportInteraction();
	const botNameSlug = currentSupportInteraction
		? currentSupportInteraction.bot_slug || ODIE_DEFAULT_BOT_SLUG_LEGACY
		: dynamicNewInteractionsBotSlug;

	/**
	 * Tracking event.
	 * Handler to make sure all requests are the same.
	 */
	const trackEvent = useCallback(
		( eventName: string, properties: Record< string, unknown > = {} ) => {
			recordTracksEvent(
				`calypso_odie_${ eventName }`,
				withSiteContext(
					{
						...properties,
						chat_id: mainChatState?.odieId,
						bot_name_slug: botNameSlug,
						// Only set when support was opened from checkout in the checkout support experiment.
						...( checkoutSupportVariation && {
							checkout_support_variation: checkoutSupportVariation,
						} ),
					},
					'selected_site',
					selectedSiteId
				)
			);
		},
		[ botNameSlug, checkoutSupportVariation, mainChatState, selectedSiteId ]
	);

	// A pending request for a human belongs to the chat it was made in.
	const odieIdRef = useRef( mainChatState?.odieId );
	odieIdRef.current = mainChatState?.odieId;
	// So is the routing step's hint for the message box, which goes when the request does.
	const [ pendingHumanSupport, setPendingHumanSupport ] = useState< {
		request: HumanSupportRequest;
		odieId: Chat[ 'odieId' ];
		inputHint: string | null;
	} | null >( null );
	const pendingInThisChat =
		pendingHumanSupport && pendingHumanSupport.odieId === mainChatState?.odieId
			? pendingHumanSupport
			: null;
	const pendingHumanSupportRequest = pendingInThisChat?.request ?? null;
	const humanSupportInputHint = pendingInThisChat?.inputHint ?? null;
	const setPendingHumanSupportRequest = useCallback( ( request: HumanSupportRequest | null ) => {
		setPendingHumanSupport(
			request ? { request, odieId: odieIdRef.current, inputHint: null } : null
		);
	}, [] );
	const setHumanSupportInputHint = useCallback( ( inputHint: string | null ) => {
		setPendingHumanSupport( ( pending ) =>
			pending && pending.inputHint !== inputHint ? { ...pending, inputHint } : pending
		);
	}, [] );

	const clearChat = useCallback( () => {
		trackEvent( 'chat_cleared', {} );
		navigate( '/odie' );
	}, [ trackEvent, navigate ] );

	/**
	 * Add a new message to the chat.
	 */
	const addMessage = ( message: Message | Message[] ) => {
		setMainChatState( ( prevChat ) => ( {
			...prevChat,
			messages: [ ...prevChat.messages, ...( Array.isArray( message ) ? message : [ message ] ) ],
		} ) );
	};

	/**
	 * Set the status of the chat.
	 */
	const setChatStatus = ( status: ChatStatus ) => {
		setMainChatState( ( prevChat ) => ( { ...prevChat, status } ) );
	};

	/**
	 * Version for Odie API.
	 * Set this query param to override the version in the request.
	 */
	const urlSearchParams = new URLSearchParams( window.location.search );
	const versionParams = urlSearchParams.get( 'version' );
	const overriddenVersion = versionParams || version || newInteractionsBotVersion;

	return (
		<OdieAssistantContext.Provider
			value={ {
				addMessage,
				botName,
				newInteractionsBotSlug: dynamicNewInteractionsBotSlug,
				newLoggedOutInteractionsBotSlug,
				chat: mainChatState,
				setChat: setMainChatState,
				refreshChatInBackground,
				clearChat,
				currentUser,
				isChatLoaded,
				isMinimized,
				experimentVariationName,
				isUserEligibleForPaidSupport,
				hasOpenZendeskChat,
				canConnectToZendesk,
				isLoadingCanConnectToZendesk,
				hasUserEverEscalatedToHumanSupport,
				isLoadingZendeskHistory,
				selectedSiteId,
				selectedSiteURL,
				userFieldMessage,
				userFieldFlowName,
				zendeskConversationTags,
				zendeskIntegrationKey,
				humanSupportRouting,
				pendingHumanSupportRequest,
				setPendingHumanSupportRequest,
				humanSupportInputHint,
				setHumanSupportInputHint,
				externalChatProvider,
				externalChatId,
				setChatStatus,
				setExperimentVariationName,
				trackEvent,
				version: overriddenVersion,
				forceEmailSupport,
				isChatRestricted,
				launcherContext,
				aiDisclosureLine,
				checkoutSupportVariation,
			} }
		>
			{ children }
		</OdieAssistantContext.Provider>
	);
};
