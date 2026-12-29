import { useCallback, useRef } from '@wordpress/element';
import Smooch from 'smooch';
import { AgentFile, Message, Chat } from '../../types';
import { trackConversationStart } from '../../utils/track-conversation-start';
import { MAX_MESSAGE_LENGTH } from '../notices/use-message-size-error-notice';

interface UseSendMessageHandlerProps {
	inputValue: string;
	setInputValue: ( value: string | ( ( current: string ) => string ) ) => void;
	hasAttachments: boolean;
	isChatBusy: boolean;
	chat: Chat;
	sendAttachments: () => void;
	uploadFilesToAgent: () => Promise< AgentFile[] | null >;
	textareaRef: React.RefObject< HTMLTextAreaElement | null >;
	trackEvent: ( event: string, props?: Record< string, unknown > ) => void;
	sendMessage: ( message: Message ) => Promise< unknown >;
}

export function useSendMessageHandler( {
	inputValue,
	setInputValue,
	hasAttachments,
	isChatBusy,
	chat,
	sendAttachments,
	uploadFilesToAgent,
	textareaRef,
	trackEvent,
	sendMessage,
}: UseSendMessageHandlerProps ) {
	const chatOnShowRef = useRef( chat );
	chatOnShowRef.current = chat;

	return useCallback( async () => {
		const message = inputValue.trim().substring( 0, MAX_MESSAGE_LENGTH );

		// Allow submission if there's either a message or attachments
		if ( ( message === '' && ! hasAttachments ) || isChatBusy ) {
			return;
		}

		let files: AgentFile[] = [];

		if ( chat?.provider === 'odie' ) {
			// The AI needs a question to go with the files.
			if ( hasAttachments && message ) {
				const uploadedFiles = await uploadFilesToAgent();
				if ( ! uploadedFiles ) {
					return;
				}
				// The message and its files belong to the chat they were written in.
				if (
					chatOnShowRef.current.odieId !== chat.odieId ||
					chatOnShowRef.current.provider !== chat.provider
				) {
					return;
				}
				files = uploadedFiles;
				// Keep what the user wrote during the upload.
				setInputValue( ( current ) => ( current === inputValue ? '' : current ) );
			} else {
				setInputValue( '' );
			}
		} else if ( chat.conversationId ) {
			Smooch?.stopTyping?.();
			sendAttachments();
		}

		if ( ! message ) {
			textareaRef.current?.focus();
			return;
		}

		try {
			trackConversationStart( chat, inputValue, trackEvent );

			trackEvent( 'chat_message_action_send', {
				message_length: inputValue.length,
				provider: chat?.provider,
			} );

			const messageObj = {
				content: inputValue,
				role: 'user',
				type: 'message',
			} as Message;

			if ( files.length ) {
				messageObj.context = { site_id: null, file_parts: files };
			}

			if ( chat?.provider === 'zendesk' ) {
				messageObj.metadata = {
					temporary_id: crypto.randomUUID(),
					local_timestamp: Date.now() / 1000,
				};
			}

			sendMessage( messageObj ).catch( ( error ) => {
				if ( error?.type === 'abort' ) {
					setInputValue( inputValue );
				}
			} );

			// Clear input after zendesk messages are sent
			if ( chat?.provider === 'zendesk' ) {
				setInputValue( '' );
			}

			trackEvent( 'chat_message_action_receive', {
				message_length: inputValue.length,
				provider: chat?.provider,
			} );
		} catch ( e ) {
			const error = e as Error;
			trackEvent( 'chat_message_error', {
				error: error?.message,
			} );
		} finally {
			textareaRef.current?.focus();
		}
	}, [
		inputValue,
		isChatBusy,
		chat?.provider,
		chat.odieId,
		chat.messages,
		sendMessage,
		trackEvent,
		chat.conversationId,
		sendAttachments,
		uploadFilesToAgent,
		hasAttachments,
		setInputValue,
		textareaRef,
	] );
}
