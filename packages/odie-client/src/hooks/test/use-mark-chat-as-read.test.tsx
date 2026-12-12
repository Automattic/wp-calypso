import { act, renderHook } from '@testing-library/react';
import { vi } from 'vitest';
import { useMarkChatAsRead } from '../use-mark-chat-as-read';

const mockSmooch = vi.hoisted( () => ( { markAllAsRead: vi.fn(), on: vi.fn(), off: vi.fn() } ) );
const mockRemoveUnreadReplies = vi.hoisted( () => vi.fn() );
const mockGetUnreadNotifications = vi.hoisted( () => vi.fn() );
// Changed by the minimized test.
let mockIsMinimized = false;

vi.mock( 'smooch', () => ( { default: mockSmooch } ) );

vi.mock( '@automattic/zendesk-client', () => ( {
	removeUnreadRepliesFromDocumentTitle: mockRemoveUnreadReplies,
	useGetUnreadConversations: () => mockGetUnreadNotifications,
} ) );

vi.mock( '@wordpress/data', () => ( {
	useSelect: ( selector: ( select: unknown ) => unknown ) =>
		selector( () => ( {
			getIsChatLoaded: () => true,
			getIsMinimized: () => mockIsMinimized,
		} ) ),
} ) );

vi.mock( '../../constants', () => ( { HELP_CENTER_STORE: 'automattic/help-center' } ) );

vi.mock( '../../context', () => ( {
	useOdieAssistantContext: () => ( { chat: { conversationId: 'conversation-1' } } ),
} ) );

const setVisibility = ( state: DocumentVisibilityState ) => {
	Object.defineProperty( document, 'visibilityState', { configurable: true, get: () => state } );
	document.dispatchEvent( new Event( 'visibilitychange' ) );
};

describe( 'useMarkChatAsRead', () => {
	beforeEach( () => {
		vi.clearAllMocks();
		mockIsMinimized = false;
		setVisibility( 'visible' );
	} );

	/**
	 * Marking a reply read while the customer can't see it took "(1) New message" out of the tab
	 * title before they saw the reply, and told the agent it was seen.
	 */
	test.each( [
		[ 'the customer is on another tab', 'hidden' as const, false ],
		[ 'the Help Center is minimized', 'visible' as const, true ],
	] )( 'does not mark the chat read while %s', ( _, visibility, isMinimized ) => {
		setVisibility( visibility );
		mockIsMinimized = isMinimized;

		renderHook( () => useMarkChatAsRead() );

		expect( mockSmooch.markAllAsRead ).not.toHaveBeenCalled();
	} );

	/**
	 * DOTSUP-600: the tab title shows "(1) New message" until the customer comes back to the chat.
	 */
	test( 'marks the chat read and clears it from the tab title when the customer comes back', () => {
		setVisibility( 'hidden' );
		renderHook( () => useMarkChatAsRead() );

		act( () => setVisibility( 'visible' ) );

		expect( mockSmooch.markAllAsRead ).toHaveBeenCalledWith( 'conversation-1' );
		expect( mockRemoveUnreadReplies ).toHaveBeenCalledWith( 'conversation-1' );
	} );

	/**
	 * Otherwise a reply that arrives while the customer is reading the chat would stay unread.
	 */
	test( 'marks a reply read when it arrives while the customer sees the chat', () => {
		renderHook( () => useMarkChatAsRead() );
		const [ , onMessage ] = mockSmooch.on.mock.calls.find(
			( [ event ] ) => event === 'message:received'
		)!;
		mockSmooch.markAllAsRead.mockClear();

		onMessage( {}, { conversation: { id: 'conversation-1' } } );

		expect( mockSmooch.markAllAsRead ).toHaveBeenCalledWith( 'conversation-1' );
	} );
} );
