import { useCallback } from 'react';
import Smooch from 'smooch';
import { useGetUnreadConversations } from './use-get-unread-conversations';
import { zendeskMessageConverter } from './zendesk-message-converter';
import type { ZendeskMessage } from './types';

export const convertZendeskMessages = ( messages: ZendeskMessage[] ) =>
	messages
		// exclude form and formResponses messages from being rendered
		.filter( ( message ) => message.type !== 'form' && message.type !== 'formResponse' )
		.map( zendeskMessageConverter );

const parseResponse = ( conversation: Conversation ) => ( {
	...conversation,
	messages: convertZendeskMessages( conversation?.messages ),
} );

/**
 * Get the conversation for the Zendesk conversation.
 */
export const useGetZendeskConversation = () => {
	const getUnreadNotifications = useGetUnreadConversations();

	return useCallback(
		( conversationId: string ) => {
			if ( ! conversationId ) {
				return null;
			}

			// Load the conversation before reading it. Smooch's copy keeps the last message the user sent
			// as "sending" until the conversation loads again, so it would show as not delivered.
			// Loading also focuses the conversation, which typing events need. If it fails, the chat
			// still shows Smooch's copy.
			return Smooch.loadConversation( conversationId )
				.catch( () => undefined )
				.then( () => Smooch.getConversationById( conversationId ) )
				.then( ( conversation ) => {
					Smooch.markAllAsRead( conversation.id );
					getUnreadNotifications();
					return parseResponse( conversation );
				} );
		},
		[ getUnreadNotifications ]
	);
};
