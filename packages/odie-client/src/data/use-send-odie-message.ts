import { HelpCenter, HelpCenterSelect } from '@automattic/data-stores';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import apiFetch from '@wordpress/api-fetch';
import { useDispatch, useSelect } from '@wordpress/data';
import { useCallback, useEffect, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import wpcomRequest, { canAccessWpcomApis } from 'wpcom-proxy-request';
import {
	CHECKOUT_SUPPORT_HYBRID_BOT_VERSION,
	ODIE_NEW_INTERACTIONS_BOT_SLUG,
	getOdieRateLimitMessage,
	getOdieEmailFallbackMessage,
	getOdieErrorMessageNonEligible,
	getExistingConversationMessage,
	getConversationLimitReachedMessage,
	getErrorMessageUnknownError,
} from '../constants';
import { useOdieAssistantContext } from '../context';
import { useRequestHumanSupport } from '../hooks';
import { useLoggedOutSession } from '../hooks/use-logged-out-session';
import { useOpenInteractionStatusMap } from '../hooks/use-open-interaction-status-map';
import {
	generateUUID,
	getHumanSupportFlags,
	getOdieIdFromInteraction,
	getIsRequestingHumanSupport,
	NO_HUMAN_SUPPORT_FLAGS,
	withHumanSupportFlags,
} from '../utils';
import { hasRecentEscalationAttempt } from '../utils/chat-utils';
import { getBotSlug } from '../utils/get-bot-slug';
import { getOpenLiveInteractions } from '../utils/get-open-live-interactions';
import { getIsAgentsManagerAvailable } from '../utils/is-agents-manager-available';
import { requestLoggedOutWpcomOdie } from './request-logged-out-wpcom-odie';
import { useCurrentSupportInteraction } from './use-current-support-interaction';
import { useManageSupportInteraction } from '.';
import type {
	Chat,
	HumanSupportRequest,
	Message,
	ReturnedChat,
	SupportInteraction,
} from '../types';

const HELP_CENTER_STORE = HelpCenter.register();

type OdieError = { code?: string; data?: { chat_id?: number } };

const getErrorMessageForSiteIdAndInternalMessageId = (
	selectedSiteId: number | null | undefined,
	internal_message_id: string
): Message => {
	return {
		content: getOdieErrorMessageNonEligible(),
		internal_message_id,
		role: 'bot',
		type: 'message',
		context: {
			site_id: selectedSiteId ?? null,
			flags: {
				forward_to_human_support: true,
				hide_disclaimer_content: false,
				show_ai_avatar: true,
				is_error_message: true,
			},
		},
	};
};

/**
 * Sends a new message to ODIE.
 * If the chat_id is not set, it will create a new chat and send a message to the chat.
 * @returns useMutation return object.
 */
export const useSendOdieMessage = ( signal: AbortSignal ) => {
	const { data: currentSupportInteraction } = useCurrentSupportInteraction();
	const { setLoggedOutOdieChat } = useDispatch( HELP_CENTER_STORE );
	const location = useLocation();

	const {
		isLoggedOutSession,
		loggedOutOdieChatId,
		sessionId,
		botSlug: loggedOutOdieBotSlug,
	} = useLoggedOutSession();

	const currentUser = useSelect(
		( select ) => ( select( HELP_CENTER_STORE ) as HelpCenterSelect ).getCurrentUser(),
		[]
	);
	const isLoggedIn = !! currentUser?.ID;

	const odieId = loggedOutOdieChatId || getOdieIdFromInteraction( currentSupportInteraction );

	const { addEventToInteraction, startNewInteraction } = useManageSupportInteraction();
	const requestHumanSupport = useRequestHumanSupport();

	const internal_message_id = generateUUID();
	const queryClient = useQueryClient();
	const navigate = useNavigate();
	const [ pendingEscalation, setPendingEscalation ] = useState< HumanSupportRequest | null >(
		null
	);

	// Zendesk reads the chat ID from context on the next render.
	useEffect( () => {
		if ( pendingEscalation ) {
			requestHumanSupport( pendingEscalation );
			setPendingEscalation( null );
		}
	}, [ requestHumanSupport, pendingEscalation ] );

	const {
		selectedSiteId,
		version,
		setChat,
		setExperimentVariationName,
		chat,
		isUserEligibleForPaidSupport,
		canConnectToZendesk,
		forceEmailSupport,
		humanSupportRouting,
		trackEvent,
		newInteractionsBotSlug,
		newLoggedOutInteractionsBotSlug,
		externalChatProvider,
		externalChatId,
		checkoutSupportVariation,
	} = useOdieAssistantContext();

	const botSlug = getBotSlug(
		currentSupportInteraction,
		newInteractionsBotSlug,
		loggedOutOdieBotSlug ?? newLoggedOutInteractionsBotSlug,
		// The user can be logged in but still wants to continue the logged out session.
		isLoggedOutSession || ! isLoggedIn
	);

	const updateInteractionContext = useCallback(
		( interaction: SupportInteraction ) => {
			const params = new URLSearchParams( location.search );
			params.set( 'id', interaction.uuid );
			navigate( `${ location.pathname }?${ params.toString() }`, { replace: true } );
		},
		[ location.pathname, location.search, navigate ]
	);

	const updateLoggedOutSession = useCallback(
		( chatId: number, sessionId: string, botSlug: string ) => {
			const params = new URLSearchParams( location.search );
			params.set( 'chatId', chatId.toString() );
			params.set( 'sessionId', sessionId );
			params.set( 'botSlug', botSlug );
			navigate( `${ location.pathname }?${ params.toString() }`, { replace: true } );
			setLoggedOutOdieChat( { odieId: chatId, sessionId, botSlug } );
		},
		[ location.pathname, location.search, navigate, setLoggedOutOdieChat ]
	);

	const hasBeenWarnedAboutExistingConversation = chat?.messages?.some(
		( message ) =>
			message.internal_message_id === getExistingConversationMessage().internal_message_id
	);

	const hasTriedToEscalateToSupport = hasRecentEscalationAttempt( chat );

	const interactionStatusByUuid = useOpenInteractionStatusMap();

	/*
		Adds a message to the chat.
		If the message is a request for human support, it will escalate the chat to human support, if eligible.
		If email support is forced, it will add an email fallback message.
	*/
	const addMessage = ( {
		message,
		props = {},
		isFromError = false,
	}: {
		message: Message | Message[];
		props?: Partial< Chat >;
		isFromError: boolean;
	} ) => {
		// Compute from a fresh Smooch snapshot at call time: Smooch can mutate its
		// conversation list outside React without triggering a re-render.
		const { mostRecentSupportInteractionId: warnAboutExistingConversation, hasReachedLimit } =
			getOpenLiveInteractions( interactionStatusByUuid );

		if ( ! Array.isArray( message ) ) {
			if ( getIsRequestingHumanSupport( message ) ) {
				if ( hasReachedLimit ) {
					setChat( ( prevChat ) => ( {
						...prevChat,
						...props,
						messages: [ ...prevChat.messages, getConversationLimitReachedMessage() ],
						status: 'loaded',
					} ) );
					return;
				} else if ( forceEmailSupport ) {
					setChat( ( prevChat ) => ( {
						...prevChat,
						...props,
						messages: [ ...prevChat.messages, getOdieEmailFallbackMessage() ],
						status: 'loaded',
					} ) );
					return;
				} else if (
					warnAboutExistingConversation &&
					! hasBeenWarnedAboutExistingConversation &&
					! hasTriedToEscalateToSupport
				) {
					trackEvent( 'chat_existing_conversation_prompt' );
					setChat( ( prevChat ) => ( {
						...prevChat,
						...props,
						// Its "connect me with someone new" button needs the bot's flags.
						messages: [
							...prevChat.messages,
							withHumanSupportFlags( getExistingConversationMessage(), message ),
						],
						status: 'loaded',
					} ) );
					return;
				} else if (
					! chat.conversationId &&
					canConnectToZendesk &&
					// With a routing step, the host decides who gets a human.
					( isUserEligibleForPaidSupport || !! humanSupportRouting )
				) {
					setChat( ( prevChat ) => ( {
						...prevChat,
						...props,
					} ) );

					setPendingEscalation( {
						createdFrom: 'automatic_escalation',
						isFromError,
						escalationOnSecondAttempt: hasTriedToEscalateToSupport,
						flags: getHumanSupportFlags( message ),
					} );
					return;
				}

				trackEvent( 'failed_to_escallate_to_support', {
					odie_id: chat?.odieId,
					chat_conversation_id: chat?.conversationId,
					can_connect_to_zendesk: canConnectToZendesk,
					is_user_eligible_for_paid_support: isUserEligibleForPaidSupport,
					warn_about_existing_conversation: warnAboutExistingConversation,
					has_been_warned_about_existing_conversation: hasBeenWarnedAboutExistingConversation,
				} );
			}
		}

		setChat( ( prevChat ) => ( {
			...prevChat,
			...props,
			messages: [ ...prevChat.messages, ...( Array.isArray( message ) ? message : [ message ] ) ],
			status: 'loaded',
		} ) );
	};

	// Odie can save the first question before failing to reply. The proxy can resolve
	// with the same error body that a direct request rejects with.
	const rememberHandoffChat = ( response: OdieError & { chat_id?: number } ) => {
		if ( isLoggedOutSession || odieId || chat.odieId ) {
			return;
		}

		const chatId =
			response.code === 'process_user_message_error' ? response.data?.chat_id : response.chat_id;
		if ( chatId && Number.isSafeInteger( chatId ) && chatId > 0 ) {
			setChat( ( prevChat ) => ( {
				...prevChat,
				handoffChat: { odieId: chatId, locationKey: location.key },
			} ) );
		}
	};

	return useMutation< ReturnedChat, Error & OdieError, Message, string >( {
		mutationFn: async ( message: Message ): Promise< ReturnedChat > => {
			const chatIdSegment = odieId ? `/${ odieId }` : '';
			// Odie keeps the version a chat started with, so only a new hybrid chat names it.
			const requestVersion =
				version ||
				( ! odieId &&
				checkoutSupportVariation === 'hybrid' &&
				botSlug === ODIE_NEW_INTERACTIONS_BOT_SLUG
					? CHECKOUT_SUPPORT_HYBRID_BOT_VERSION
					: undefined );

			const url = window.location.href;
			const pathname = window.location.pathname;

			const currentScreen = { url };
			const isAgentsManagerAvailable = getIsAgentsManagerAvailable();
			const context = {
				selectedSiteId,
				currentScreen,
				pathname,
				isAgentsManagerAvailable,
				...( checkoutSupportVariation && { checkoutSupportVariation } ),
			};

			if ( canAccessWpcomApis() ) {
				if ( isLoggedOutSession ) {
					return requestLoggedOutWpcomOdie< ReturnedChat >(
						`/odie/chat/${ botSlug }${ chatIdSegment }`,
						{
							method: 'POST',
							signal,
							body: {
								message: message.content,
								...( requestVersion && { version: requestVersion } ),
								...( sessionId && { session_id: sessionId } ),
								...( externalChatProvider && {
									external_chat_provider: externalChatProvider,
								} ),
								...( externalChatId && { external_chat_id: externalChatId } ),
								context,
							},
						}
					);
				}

				return wpcomRequest< ReturnedChat >( {
					method: 'POST',
					path: `/odie/chat/${ botSlug }${ chatIdSegment }`,
					apiNamespace: 'wpcom/v2',
					signal,
					body: {
						message: message.content,
						...( requestVersion && { version: requestVersion } ),
						...( externalChatProvider && { external_chat_provider: externalChatProvider } ),
						...( externalChatId && { external_chat_id: externalChatId } ),
						context,
					},
				} );
			}

			return apiFetch< ReturnedChat >( {
				path: `/help-center/odie/chat/${ botSlug }${ chatIdSegment }`,
				method: 'POST',
				signal,
				data: {
					message: message.content,
					...( requestVersion && { version: requestVersion } ),
					...( sessionId && { session_id: sessionId } ),
					...( externalChatProvider && { external_chat_provider: externalChatProvider } ),
					...( externalChatId && { external_chat_id: externalChatId } ),
					context,
				},
			} );
		},
		onMutate: () => {
			setChat( ( prevChat ) => ( { ...prevChat, status: 'sending', handoffChat: undefined } ) );
			return location.key;
		},
		onSuccess: async ( returnedChat, _message, sentFrom ) => {
			if (
				! returnedChat.messages ||
				returnedChat.messages.length === 0 ||
				! returnedChat.messages[ 0 ].content
			) {
				if ( sentFrom !== location.key ) {
					return;
				}
				rememberHandoffChat( returnedChat );
				if ( ( isUserEligibleForPaidSupport || !! humanSupportRouting ) && canConnectToZendesk ) {
					setPendingEscalation( {
						createdFrom: 'empty_response_error',
						isFromError: true,
						errorReason: `messages: ${ returnedChat.messages
							?.map( ( message ) => message.content )
							.join( '|' ) }`,
						flags: NO_HUMAN_SUPPORT_FLAGS,
					} );
				} else {
					// User is not eligible for premium support - show error message with support buttons
					const errorMessage = getErrorMessageForSiteIdAndInternalMessageId(
						selectedSiteId,
						internal_message_id
					);

					addMessage( { message: errorMessage, props: {}, isFromError: true } );
				}
				return;
			}

			const chatId = returnedChat.chat_id;
			let supportInteraction = currentSupportInteraction;

			try {
				if ( isLoggedOutSession ) {
					// If the user is not logged in, we don't need to create a new support interaction.
					updateLoggedOutSession( chatId, returnedChat.session_id, botSlug );
				} else if ( ! supportInteraction && chatId ) {
					supportInteraction = await startNewInteraction( {
						event_external_id: chatId.toString(),
						event_source: 'odie',
					} );
				} else if ( supportInteraction && chatId && String( chatId ) !== String( odieId ?? '' ) ) {
					supportInteraction = await addEventToInteraction( {
						interactionId: supportInteraction.uuid,
						eventData: {
							event_external_id: chatId.toString(),
							event_source: 'odie',
						},
					} );
				}
			} catch ( error ) {
				trackEvent( 'error_updating_support_interaction', {
					error_message:
						error instanceof Error ? error.message : ( error?.toString?.() ?? 'Unknown error' ),
					existing_interaction_id: supportInteraction?.uuid ?? null,
					chat_id: chatId ?? null,
				} );
			}

			if ( supportInteraction ) {
				updateInteractionContext( supportInteraction );
			}

			const botMessage: Message = {
				message_id: returnedChat.messages[ 0 ].message_id,
				internal_message_id,
				content: returnedChat.messages[ 0 ].content,
				role: 'bot',
				simulateTyping: returnedChat.messages[ 0 ].simulateTyping,
				type: 'message',
				context: returnedChat.messages[ 0 ].context,
			};
			trackEvent( 'bot_reply_received', {
				forward_to_human_support: !! botMessage.context?.flags?.forward_to_human_support,
			} );
			setExperimentVariationName( returnedChat.experiment_name );
			addMessage( {
				message: botMessage,
				props: { odieId: returnedChat.chat_id },
				isFromError: false,
			} );
		},
		onSettled: () => {
			// Match on the chat id alone: `useOdieChat` keys it as a number, after a bot slug with
			// its own fallbacks.
			queryClient.invalidateQueries( {
				queryKey: [ 'odie-chat' ],
				predicate: ( { queryKey } ) => !! odieId && String( queryKey[ 2 ] ) === odieId,
			} );
		},
		onError: ( error, _message, sentFrom ) => {
			if ( sentFrom !== location.key || ( error instanceof Event && error.type === 'abort' ) ) {
				return;
			}

			rememberHandoffChat( error );
			const isRateLimitError = error.message?.includes( '429' );

			if ( isRateLimitError ) {
				// Handle rate limit error with standard rate limit message
				const message: Message = { ...getOdieRateLimitMessage(), internal_message_id };
				addMessage( { message, props: {}, isFromError: true } );
			} else if ( isUserEligibleForPaidSupport && canConnectToZendesk ) {
				const errorMessage = getErrorMessageUnknownError();
				addMessage( { message: errorMessage, props: {}, isFromError: true } );

				trackEvent( 'error_sending_odie_message', {
					error_message: error instanceof Error ? error.toString() : 'unknown_error',
				} );
			} else {
				// User is not eligible for premium support - show error message with support buttons
				const errorMessage: Message = getErrorMessageForSiteIdAndInternalMessageId(
					selectedSiteId,
					internal_message_id
				);

				addMessage( { message: errorMessage, props: {}, isFromError: true } );
			}
		},
	} );
};
