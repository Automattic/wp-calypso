import { useGetUnreadConversations } from '@automattic/zendesk-client';
import { useSelect } from '@wordpress/data';
import { useEffect, useSyncExternalStore } from '@wordpress/element';
import Smooch from 'smooch';
import { HELP_CENTER_STORE } from '../constants';
import { useOdieAssistantContext } from '../context';
import type { HelpCenterSelect } from '@automattic/data-stores';

const subscribeToVisibility = ( onChange: () => void ) => {
	document.addEventListener( 'visibilitychange', onChange );
	return () => document.removeEventListener( 'visibilitychange', onChange );
};

const isTabVisible = () => document.visibilityState === 'visible';

/**
 * Marks the open Zendesk chat as read while the customer can see it: the tab is in front and the
 * Help Center isn't minimized. Read receipts and the unread badge follow from it.
 */
export const useMarkChatAsRead = () => {
	const { chat } = useOdieAssistantContext();
	const { conversationId } = chat;
	// A load can bring replies that never arrived as events, such as after the connection dropped.
	const isLoading = chat.status === 'loading';
	const { isChatLoaded, isMinimized } = useSelect( ( select ) => {
		const helpCenterSelect: HelpCenterSelect = select( HELP_CENTER_STORE );
		return {
			isChatLoaded: helpCenterSelect.getIsChatLoaded(),
			isMinimized: helpCenterSelect.getIsMinimized(),
		};
	}, [] );
	const isVisible = useSyncExternalStore( subscribeToVisibility, isTabVisible );
	const getUnreadNotifications = useGetUnreadConversations();
	const canSeeChat = isChatLoaded && ! isLoading && ! isMinimized && isVisible;

	useEffect( () => {
		if ( ! conversationId || ! canSeeChat ) {
			return;
		}

		const markAsRead = () => {
			Smooch.markAllAsRead( conversationId );
			getUnreadNotifications();
		};

		const markReplyAsRead = ( message: unknown, data: ConversationData ) => {
			if ( data.conversation.id === conversationId ) {
				markAsRead();
			}
		};

		markAsRead();
		Smooch.on( 'message:received', markReplyAsRead );

		return () => {
			Smooch?.off?.( 'message:received', markReplyAsRead );
		};
	}, [ conversationId, canSeeChat, getUnreadNotifications ] );
};
