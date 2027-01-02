import { _n, sprintf } from '@wordpress/i18n';

// Replies that came in while the customer was on another tab, until they come back.
let unreadReplies = 0;
let titleBeforeUnread = '';
let unreadTitle = '';

const restoreDocumentTitleWhenBack = () => {
	if ( document.visibilityState !== 'visible' ) {
		return;
	}

	document.removeEventListener( 'visibilitychange', restoreDocumentTitleWhenBack );
	// Leave the title alone if something else changed it after we did.
	if ( document.title === unreadTitle ) {
		document.title = titleBeforeUnread;
	}
	unreadReplies = 0;
	titleBeforeUnread = '';
	unreadTitle = '';
};

/**
 * Shows "(1) New message" in the tab title when a support reply arrives while the customer is on
 * another tab, since the notification sound alone is easy to miss. It stays until they come back.
 */
export const addUnreadReplyToDocumentTitle = () => {
	if ( document.visibilityState === 'visible' ) {
		return;
	}

	// On the first reply, or if the page changed the title since the last one.
	if ( document.title !== unreadTitle ) {
		titleBeforeUnread = document.title;
	}
	unreadReplies++;
	unreadTitle = sprintf(
		/* translators: %d is the number of unread support chat messages. Shown in the browser tab title. */
		_n( '(%d) New message', '(%d) New messages', unreadReplies, __i18n_text_domain__ ),
		unreadReplies
	);
	document.title = unreadTitle;
	document.addEventListener( 'visibilitychange', restoreDocumentTitleWhenBack );
};

/**
 * The page's own title, for code that sets the title and restores it later: restoring
 * "(1) New message" would leave it there after the customer is back.
 */
export const getDocumentTitleWithoutUnreadReplies = () =>
	document.title === unreadTitle ? titleBeforeUnread : document.title;
