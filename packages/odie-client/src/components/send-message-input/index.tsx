import '@automattic/agenttic-ui/index.css';
import { useInput } from '@automattic/agenttic-ui';
import { HelpCenterSelect } from '@automattic/data-stores';
import { useHasEnTranslation } from '@automattic/i18n-utils';
import { useConnectionStatusNotice } from '@automattic/zendesk-client';
import { ExternalLink } from '@wordpress/components';
import { useSelect } from '@wordpress/data';
import {
	createInterpolateElement,
	useCallback,
	useEffect,
	useId,
	useRef,
	useState,
} from '@wordpress/element';
import { __ } from '@wordpress/i18n';
import { useSearchParams } from 'react-router-dom';
import Smooch from 'smooch';
import { HELP_CENTER_STORE } from '../../constants';
import { useOdieAssistantContext } from '../../context';
import { useSendChatMessage } from '../../hooks';
import { useIsWaitingForFirstMessage } from '../../hooks/use-is-pending-direct-chat';
import { AgentUIFooter } from '../chat-footer';
import { EmailFallbackNotice } from '../email-fallback-notice';
import { useMessageSizeErrorNotice } from '../notices';
import { useAttachmentHandler } from './use-attachment-handler';
import { useSendMessageHandler } from './use-send-message-handler';
import type { Message } from '../../types';

const AiDisclosureLink = ( { children }: { children?: React.ReactNode } ) => (
	<ExternalLink href="https://automattic.com/ai-guidelines">{ children }</ExternalLink>
);

const AiDisclosure = ( { id }: { id: string } ) => {
	const hasEnTranslation = useHasEnTranslation();

	return (
		<div className="odie-ai-disclosure" id={ id }>
			{ createInterpolateElement(
				hasEnTranslation(
					'Responses may be inaccurate. <a>Learn more</a>',
					undefined,
					__i18n_text_domain__
				)
					? __( 'Responses may be inaccurate. <a>Learn more</a>', __i18n_text_domain__ )
					: __(
							'You’re chatting with an AI assistant. Responses may be inaccurate. <a>Learn more</a>',
							__i18n_text_domain__
						),
				{
					a: <AiDisclosureLink />,
				}
			) }
		</div>
	);
};

const getTextAreaPlaceholder = (
	shouldDisableInputField: boolean,
	cantTransferToZendesk: boolean,
	inputHint: string | null
) => {
	if ( cantTransferToZendesk ) {
		return __( 'Oops, something went wrong', __i18n_text_domain__ );
	}
	if ( shouldDisableInputField ) {
		return __( 'Just a moment…', __i18n_text_domain__ );
	}
	return inputHint ?? __( 'Ask anything…', __i18n_text_domain__ );
};

export const OdieSendMessageButton = ( {
	aiDisclosureId,
	inputHint = null,
}: { aiDisclosureId?: string; inputHint?: string | null } = {} ) => {
	const divContainerRef = useRef< HTMLDivElement >( null );
	const {
		trackEvent,
		chat,
		canConnectToZendesk,
		forceEmailSupport,
		isChatRestricted,
		isUserEligibleForPaidSupport,
		setPendingHumanSupportRequest,
	} = useOdieAssistantContext();
	const cantTransferToZendesk =
		( chat.messages?.[ chat.messages.length - 1 ]?.context?.flags?.forward_to_human_support &&
			! canConnectToZendesk ) ??
		false;
	const { sendMessage: sendChatMessage } = useSendChatMessage();
	// Writing to the bot moves on from a request for a human, and the routing step comes back if the
	// bot asks for one again. While the step still asks its questions, it sets a hint, and the request
	// stays so the user can still answer them.
	const sendMessage = useCallback(
		( message: Message ) => {
			if ( ! inputHint ) {
				setPendingHumanSupportRequest( null );
			}
			return sendChatMessage( message );
		},
		[ inputHint, sendChatMessage, setPendingHumanSupportRequest ]
	);
	const isWaitingForFirstMessage = useIsWaitingForFirstMessage();
	const [ searchParams ] = useSearchParams();
	// Until a chat with a human has started, a message would go to the AI instead, so hold it.
	const isStartingHumanChat =
		chat.status === 'transfer' ||
		( searchParams.get( 'provider' ) === 'zendesk' &&
			chat.provider !== 'zendesk' &&
			isUserEligibleForPaidSupport &&
			! forceEmailSupport );
	const isChatBusy = chat.status === 'loading' || chat.status === 'sending' || isStartingHumanChat;
	const isInitialLoading = chat.status === 'loading';
	const isLiveChat = chat.provider?.startsWith( 'zendesk' );
	const queryFromParam = searchParams.get( 'query' ) || '';
	// The query only starts a new conversation. It stays in the persisted route after the chat
	// gets an interaction (and after an escalation), so it must not be applied to that chat again.
	const isExistingChat = !! (
		searchParams.get( 'chatId' ) ||
		searchParams.get( 'id' ) ||
		searchParams.get( 'odieInteractionId' )
	);
	const queryForNewChat = isExistingChat ? '' : queryFromParam;
	const [ initialQuery, setInitialQuery ] = useState( queryForNewChat );
	const [ inputValue, setInputValue ] = useState( initialQuery );
	const handledInitialQueryRef = useRef< string | null >( null );
	const messageSizeNotice = useMessageSizeErrorNotice( inputValue.trim().length );

	const connectionStatus = useSelect( ( select ) => {
		const helpCenterSelect: HelpCenterSelect = select( HELP_CENTER_STORE );
		return helpCenterSelect.getZendeskConnectionStatus();
	}, [] );

	const connectionNotice = useConnectionStatusNotice( connectionStatus, isLiveChat );

	useEffect( () => {
		// Only process query param for new conversations
		// This prevents refilling the input when navigating back to an existing chat
		if ( ! isExistingChat ) {
			setInitialQuery( queryFromParam );
		}
	}, [ queryFromParam, isExistingChat ] );

	// I'm only using adjustHeight from agenttic-ui
	const { textareaRef, adjustHeight } = useInput( {
		value: inputValue,
		setValue: () => {},
		onSubmit: () => {},
		isProcessing: false,
	} );

	useEffect( () => {
		if ( isLiveChat ) {
			if ( inputValue.length > 0 ) {
				Smooch?.startTyping?.();
			} else {
				Smooch?.stopTyping?.();
			}
		}
	}, [ inputValue, isLiveChat ] );

	const {
		attachmentPreviews,
		sendAttachments,
		uploadFilesToAgent,
		handleImagePaste,
		attachmentAction,
		isAttachingFile,
		showAttachmentButton,
		AttachmentDropZone,
		badFormatNotice,
		uploadErrorNotice,
	} = useAttachmentHandler();

	const hasAttachments = !! attachmentPreviews;

	const sendMessageHandler = useSendMessageHandler( {
		inputValue,
		setInputValue,
		hasAttachments,
		isChatBusy,
		// The first message of a chat that waited for it goes to a person, so it counts as one to a person.
		chat: isWaitingForFirstMessage ? { ...chat, provider: 'zendesk' } : chat,
		sendAttachments,
		uploadFilesToAgent,
		textareaRef,
		trackEvent,
		sendMessage,
	} );

	// Focus the textarea when the component mounts
	useEffect( () => {
		textareaRef.current?.focus();
	}, [ textareaRef ] );

	// Prioritize connection status notice over message size notice
	const notice = connectionNotice || messageSizeNotice || badFormatNotice || uploadErrorNotice;

	useEffect( () => {
		function handleBlur() {
			Smooch?.stopTyping?.();
		}
		if ( isLiveChat ) {
			const textarea = textareaRef.current;
			if ( textarea ) {
				textarea.addEventListener( 'blur', handleBlur );

				return () => {
					textarea.removeEventListener( 'blur', handleBlur );
				};
			}
		}
	}, [ textareaRef, isLiveChat ] );

	const textAreaPlaceholder = getTextAreaPlaceholder(
		isChatBusy,
		cantTransferToZendesk,
		inputHint
	);

	// The box is sized to its text when the text changes. A longer placeholder, like the routing step's
	// hint, needs room too, or it's cut off after the first line.
	useEffect( () => {
		adjustHeight();
	}, [ textAreaPlaceholder, adjustHeight ] );

	const customActions = showAttachmentButton ? [ attachmentAction ] : undefined;

	const isEmailFallback = chat?.provider === 'zendesk' && forceEmailSupport;

	// Set only while the AI disclosure line shows, so the note follows the same rule.
	const showAiDisclosure = !! aiDisclosureId;

	const aiNoteId = useId();

	// ChatInput doesn't forward aria attributes to the textarea, so associate the
	// AI disclosure line and the note through the ref to have screen readers announce them on focus.
	useEffect( () => {
		const textarea = textareaRef.current;
		if ( ! textarea || ! aiDisclosureId ) {
			return;
		}
		textarea.setAttribute( 'aria-describedby', `${ aiDisclosureId } ${ aiNoteId }` );
		return () => textarea.removeAttribute( 'aria-describedby' );
	}, [ textareaRef, aiDisclosureId, aiNoteId ] );

	// Handle key events including Enter submission and paste
	const handleKeyDown = useCallback(
		( e: React.KeyboardEvent< HTMLTextAreaElement > ) => {
			if ( e.key === 'Enter' && ! e.shiftKey ) {
				e.preventDefault();
				sendMessageHandler();
			}
			handleImagePaste( e );
		},
		[ sendMessageHandler, handleImagePaste ]
	);

	const isInputEmpty = inputValue.trim() === '';

	// Disable if:
	// 1. Message is too long (messageSizeNotice)
	// 2. Input is empty AND no attachments. The AI also needs a question to go with them.
	const isDisabled =
		!! messageSizeNotice || ( isInputEmpty && ( ! hasAttachments || chat.provider === 'odie' ) );
	// When there is a reason to disable the input, we should not convey a processing state.
	const isProcessing = ( isChatBusy || isAttachingFile || cantTransferToZendesk ) && ! isDisabled;

	useEffect( () => {
		if (
			! initialQuery ||
			handledInitialQueryRef.current === initialQuery ||
			isProcessing ||
			chat.status === 'loading'
		) {
			return;
		}
		// Tracked in a ref because `setInitialQuery( '' )` can land too late: with React 18 (wp-admin),
		// sending re-renders synchronously first, so this effect ran again with the same query and sent
		// it on every render until React bailed out, leaving dozens of retrying copies behind.
		handledInitialQueryRef.current = initialQuery;
		setInputValue( initialQuery );
		setInitialQuery( '' );
		if ( chat.messages.length === 0 ) {
			sendMessageHandler();
		}
	}, [
		initialQuery,
		sendMessageHandler,
		isProcessing,
		isDisabled,
		chat.messages.length,
		chat.status,
	] );

	return (
		<>
			<div className="odie-chat-message-input-container agenttic" ref={ divContainerRef }>
				{ isEmailFallback ? (
					<EmailFallbackNotice isChatRestricted={ isChatRestricted } />
				) : (
					<AgentUIFooter
						value={ inputValue }
						onChange={ setInputValue }
						onSubmit={ sendMessageHandler }
						attachmentPreviews={ attachmentPreviews }
						onKeyDown={ handleKeyDown }
						textareaRef={ textareaRef }
						disabled={ isDisabled }
						notice={ notice }
						placeholder={ textAreaPlaceholder }
						isProcessing={ isProcessing }
						focusOnMount={ ! isInitialLoading }
						customActions={ customActions }
						actionOrder="before-submit"
					/>
				) }
				{ showAiDisclosure && <AiDisclosure id={ aiNoteId } /> }
			</div>
			<AttachmentDropZone />
		</>
	);
};
