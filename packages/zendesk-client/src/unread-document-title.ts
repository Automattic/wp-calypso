import { _n, sprintf } from '@wordpress/i18n';

// Replies that came in while the customer was on another tab, by conversation, until they read them.
const unreadReplies = new Map< string, number >();
let titleBeforeUnread = '';
let unreadTitle = '';

const updateDocumentTitle = () => {
	let count = 0;
	unreadReplies.forEach( ( replies ) => ( count += replies ) );

	if ( count === 0 ) {
		// Leave the title alone if something else changed it after we did.
		if ( document.title === unreadTitle ) {
			document.title = titleBeforeUnread;
		}
		titleBeforeUnread = '';
		unreadTitle = '';
		return;
	}

	// On the first reply, or if the page changed the title since the last one.
	if ( document.title !== unreadTitle ) {
		titleBeforeUnread = document.title;
	}
	unreadTitle = sprintf(
		/* translators: %d is the number of unread support chat messages. Shown in the browser tab title. */
		_n( '(%d) New message', '(%d) New messages', count, __i18n_text_domain__ ),
		count
	);
	document.title = unreadTitle;
};

/**
 * Shows "(1) New message" in the tab title when a support reply arrives while the customer is on
 * another tab, since the notification sound alone is easy to miss. It stays until they read the chat.
 */
export const addUnreadReplyToDocumentTitle = ( conversationId: string ) => {
	if ( typeof document === 'undefined' || document.visibilityState === 'visible' ) {
		return;
	}

	unreadReplies.set( conversationId, ( unreadReplies.get( conversationId ) ?? 0 ) + 1 );
	updateDocumentTitle();
};

/**
 * Takes a chat's replies out of the tab title once the customer has read it, here or in another tab.
 */
export const removeUnreadRepliesFromDocumentTitle = ( conversationId: string ) => {
	if ( unreadReplies.delete( conversationId ) ) {
		updateDocumentTitle();
	}
};

/**
 * The page's own title, for code that sets the title and restores it later: restoring
 * "(1) New message" would leave it there after the customer has read the chat.
 */
export const getDocumentTitleWithoutUnreadReplies = () =>
	document.title === unreadTitle ? titleBeforeUnread : document.title;
