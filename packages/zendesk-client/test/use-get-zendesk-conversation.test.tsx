import { renderHook } from '@testing-library/react';
import Smooch from 'smooch';
import { vi } from 'vitest';
import { useGetZendeskConversation } from '../src/use-get-zendesk-conversation';
import type { Mock } from 'vitest';

vi.mock( 'smooch', () => ( {
	default: {
		getConversationById: vi.fn(),
		loadConversation: vi.fn(),
		markAllAsRead: vi.fn(),
	},
} ) );

vi.mock( '../src/use-get-unread-conversations', () => ( {
	useGetUnreadConversations: () => vi.fn(),
} ) );

const smooch = Smooch as unknown as {
	getConversationById: Mock;
	loadConversation: Mock;
};

describe( 'useGetZendeskConversation', () => {
	/**
	 * Smooch keeps the last message the user sent as "sending" until the conversation loads again, so
	 * reading it first showed a delivered message as still sending after the Help Center reopened.
	 */
	it( 'returns a sent message as delivered', async () => {
		const message = { id: 'message-1', role: 'user', type: 'text', text: 'My site is down' };
		let storedMessage: Record< string, unknown > = { ...message, sendStatus: 'sending' };
		smooch.loadConversation.mockImplementation( async () => {
			storedMessage = { ...message, received: 1796208764.125 };
		} );
		smooch.getConversationById.mockImplementation( async ( id: string ) => ( {
			id,
			messages: [ storedMessage ],
		} ) );
		const getConversation = renderHook( () => useGetZendeskConversation() ).result.current;

		const conversation = await getConversation( 'conversation-1' );

		expect( conversation?.messages[ 0 ].received ).toBe( 1796208764.125 );
	} );
} );
