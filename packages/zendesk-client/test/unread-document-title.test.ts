import {
	addUnreadReplyToDocumentTitle,
	getDocumentTitleWithoutUnreadReplies,
} from '../src/unread-document-title';

const PAGE_TITLE = 'Plans ‹ example.com — WordPress.com';

const setVisibility = ( state: DocumentVisibilityState ) => {
	Object.defineProperty( document, 'visibilityState', { configurable: true, get: () => state } );
	document.dispatchEvent( new Event( 'visibilitychange' ) );
};

describe( 'unread replies in the document title', () => {
	beforeEach( () => {
		document.title = PAGE_TITLE;
		setVisibility( 'hidden' );
	} );

	afterEach( () => {
		// Coming back resets the unread replies for the next test.
		setVisibility( 'visible' );
	} );

	/**
	 * DOTSUP-600: a reply while the customer was on another tab was signalled only by a short sound.
	 */
	test( 'counts the replies that arrive while the customer is on another tab', () => {
		addUnreadReplyToDocumentTitle();
		addUnreadReplyToDocumentTitle();

		expect( document.title ).toBe( '(2) New messages' );
	} );

	/**
	 * Guards against the tab title staying "(n) New messages" after the customer is back.
	 */
	test( 'restores the page title once the customer comes back to the tab', () => {
		addUnreadReplyToDocumentTitle();

		setVisibility( 'visible' );

		expect( document.title ).toBe( PAGE_TITLE );
	} );

	/**
	 * Without this, replies from before the customer's last visit would still count in the title.
	 */
	test( 'starts the count again after the customer has been back', () => {
		addUnreadReplyToDocumentTitle();
		setVisibility( 'visible' );
		setVisibility( 'hidden' );

		addUnreadReplyToDocumentTitle();

		expect( document.title ).toBe( '(1) New message' );
	} );

	/**
	 * A reply the customer watches arrive mustn't leave "(1) New message" on the tab they are on.
	 */
	test( 'leaves the title alone when a reply arrives while the customer is on the tab', () => {
		setVisibility( 'visible' );

		addUnreadReplyToDocumentTitle();

		expect( document.title ).toBe( PAGE_TITLE );
	} );

	/**
	 * The support chat restores the title it found when it closes, which brought back a stale
	 * "(1) New message" if the chat opened while the reply was in the title.
	 */
	test( 'gives the page title under the unread replies', () => {
		addUnreadReplyToDocumentTitle();

		expect( getDocumentTitleWithoutUnreadReplies() ).toBe( PAGE_TITLE );
	} );
} );
