import {
	addUnreadReplyToDocumentTitle,
	getDocumentTitleWithoutUnreadReplies,
	removeUnreadRepliesFromDocumentTitle,
} from '../src/unread-document-title';

const PAGE_TITLE = 'Plans ‹ example.com — WordPress.com';

const setVisibility = ( state: DocumentVisibilityState ) => {
	Object.defineProperty( document, 'visibilityState', { configurable: true, get: () => state } );
};

describe( 'unread replies in the document title', () => {
	beforeEach( () => {
		document.title = PAGE_TITLE;
		setVisibility( 'hidden' );
	} );

	afterEach( () => {
		// Reading every chat resets the unread replies for the next test.
		removeUnreadRepliesFromDocumentTitle( 'conversation-1' );
		removeUnreadRepliesFromDocumentTitle( 'conversation-2' );
	} );

	/**
	 * DOTSUP-600: a reply while the customer was on another tab was signalled only by a short sound.
	 */
	test( 'shows "(1) New message" when a reply arrives while the customer is on another tab', () => {
		addUnreadReplyToDocumentTitle( 'conversation-1' );

		expect( document.title ).toBe( '(1) New message' );
	} );

	/**
	 * Guards against the tab title staying "(n) New messages" after the customer has read them.
	 */
	test( 'restores the page title once the customer reads the chat', () => {
		addUnreadReplyToDocumentTitle( 'conversation-1' );
		addUnreadReplyToDocumentTitle( 'conversation-1' );

		removeUnreadRepliesFromDocumentTitle( 'conversation-1' );

		expect( document.title ).toBe( PAGE_TITLE );
	} );

	/**
	 * Reading one chat, say in a Help Center that has another chat open, mustn't hide this one's replies.
	 */
	test( 'keeps the replies of a chat the customer has not read', () => {
		addUnreadReplyToDocumentTitle( 'conversation-1' );
		addUnreadReplyToDocumentTitle( 'conversation-2' );

		removeUnreadRepliesFromDocumentTitle( 'conversation-2' );

		expect( document.title ).toBe( '(1) New message' );
	} );

	/**
	 * The chat in view marks a reply read as it arrives, maybe before the title is set, which would
	 * then keep "(1) New message" while the customer reads the chat.
	 */
	test( 'leaves the title alone when a reply arrives while the customer is on the tab', () => {
		setVisibility( 'visible' );

		addUnreadReplyToDocumentTitle( 'conversation-1' );

		expect( document.title ).toBe( PAGE_TITLE );
	} );

	/**
	 * The support chat restores the title it found when it closes, which brought back a stale
	 * "(1) New message" if the customer opened the chat to read the reply.
	 */
	test( 'gives the page title under the unread replies', () => {
		addUnreadReplyToDocumentTitle( 'conversation-1' );

		expect( getDocumentTitleWithoutUnreadReplies() ).toBe( PAGE_TITLE );
	} );
} );
