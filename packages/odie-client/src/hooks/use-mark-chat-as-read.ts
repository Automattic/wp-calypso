import {
	removeUnreadRepliesFromDocumentTitle,
	useGetUnreadConversations,
} from '@automattic/zendesk-client';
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
 * Help Center isn't minimized. Read receipts, the unread badge and the tab title all follow from it.
 */
export const useMarkChatAsRead = () => {
	const { chat } = useOdieAssistantContext();
	const { conversationId } = chat;
	const { isChatLoaded, isMinimized } = useSelect( ( select ) => {
		const helpCenterSelect: HelpCenterSelect = select( HELP_CENTER_STORE );
		return {
			isChatLoaded: helpCenterSelect.getIsChatLoaded(),
			isMinimized: helpCenterSelect.getIsMinimized(),
		};
	}, [] );
	const isVisible = useSyncExternalStore( subscribeToVisibility, isTabVisible );
	const getUnreadNotifications = useGetUnreadConversations();
	const canSeeChat = isChatLoaded && ! isMinimized && isVisible;

	useEffect( () => {
		if ( ! conversationId || ! canSeeChat ) {
			return;
		}

		const markAsRead = () => {
			Smooch.markAllAsRead( conversationId );
			removeUnreadRepliesFromDocumentTitle( conversationId );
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
