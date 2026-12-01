import { act, renderHook } from '@testing-library/react';
import { vi } from 'vitest';
import { useAutoScroll } from '../use-auto-scroll';
import type { Chat } from '../../types';

let mockChat: Pick< Chat, 'messages' | 'status' >;

vi.mock( '../../context', () => ( {
	useOdieAssistantContext: () => ( { chat: mockChat } ),
} ) );

describe( 'useAutoScroll', () => {
	beforeEach( () => {
		vi.useFakeTimers();
		vi.spyOn( window, 'requestAnimationFrame' ).mockImplementation( ( cb ) => {
			cb( 0 );
			return 0;
		} );
	} );

	afterEach( () => {
		vi.useRealTimers();
		vi.restoreAllMocks();
	} );

	/**
	 * Regression DOTSUP-604: the ongoing-conversation prompt scrolled the user's message to the
	 * top, leaving the prompt's "connect me with someone new" button below the fold.
	 */
	it( 'scrolls the end of the ongoing-conversation prompt into view after it arrives', () => {
		const container = document.createElement( 'div' );
		const userMessage = document.createElement( 'div' );
		const prompt = document.createElement( 'div' );
		userMessage.className = prompt.className = 'odie-chatbox-message';
		userMessage.scrollIntoView = vi.fn();
		prompt.scrollIntoView = vi.fn();
		container.append( userMessage, prompt );
		const ref = { current: container };
		const userChatMessage = { content: 'Talk to a human', role: 'user', type: 'message' } as const;

		mockChat = { messages: [ userChatMessage ], status: 'sending' };
		const { rerender } = renderHook( () => useAutoScroll( ref, true ) );
		mockChat = {
			messages: [
				userChatMessage,
				{
					content: '',
					role: 'bot',
					type: 'message',
					internal_message_id: 'existing-conversation-message',
				},
			],
			status: 'loaded',
		};
		rerender();
		act( () => vi.runAllTimers() );

		expect( prompt.scrollIntoView ).toHaveBeenCalledWith( {
			behavior: 'instant',
			block: 'end',
			inline: 'nearest',
		} );
		expect( userMessage.scrollIntoView ).not.toHaveBeenCalled();
	} );
} );
