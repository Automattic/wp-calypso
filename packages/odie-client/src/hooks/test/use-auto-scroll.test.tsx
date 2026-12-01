import { act, renderHook } from '@testing-library/react';
import { vi } from 'vitest';
import { useAutoScroll } from '../use-auto-scroll';
import type {
	HumanSupportRequest,
	HumanSupportRouting,
	Message,
	OdieAssistantContextInterface,
} from '../../types';

type MockContext = Pick< OdieAssistantContextInterface, 'humanSupportRouting' > & {
	chat: Pick< OdieAssistantContextInterface[ 'chat' ], 'messages' | 'status' >;
	pendingHumanSupportRequest?: HumanSupportRequest | null;
};

let mockContext: MockContext;

vi.mock( '../../context', () => ( {
	useOdieAssistantContext: () => mockContext,
} ) );

const userMessage: Message = { content: 'Talk to a human', role: 'user', type: 'message' };
const botReply: Message = { content: 'Here is how.', role: 'bot', type: 'message' };
const ongoingConversationPrompt: Message = {
	content: '',
	role: 'bot',
	type: 'message',
	internal_message_id: 'existing-conversation-message',
};

function renderInChat( context: MockContext ) {
	const chat = document.createElement( 'div' );
	Object.defineProperty( chat, 'scrollHeight', { value: 900 } );
	// jsdom doesn't scroll.
	chat.scrollTo = vi.fn();
	mockContext = context;
	const { rerender } = renderHook( () => useAutoScroll( { current: chat }, true ) );
	return { chat, rerender };
}

describe( 'useAutoScroll', () => {
	beforeEach( () => {
		vi.useFakeTimers();
		vi.spyOn( window, 'requestAnimationFrame' ).mockImplementation( ( callback ) => {
			callback( 0 );
			return 0;
		} );
	} );

	afterEach( () => {
		vi.useRealTimers();
		vi.restoreAllMocks();
	} );

	/**
	 * Regressions DOTSUP-604 and WOOPUBR-2432: the prompt's buttons, and the routing step's questions
	 * and cards, appear after the chat has scrolled, and stayed below its view.
	 */
	it.each< [ string, MockContext, unknown[] ] >( [
		[
			'under the ongoing-conversation prompt',
			{ chat: { messages: [ userMessage, ongoingConversationPrompt ], status: 'loaded' } },
			[ [ { top: 900, behavior: 'smooth' } ] ],
		],
		[
			'under a routing step',
			{
				chat: { messages: [ userMessage, botReply ], status: 'loaded' },
				humanSupportRouting: {} as HumanSupportRouting,
				pendingHumanSupportRequest: {} as HumanSupportRequest,
			},
			[ [ { top: 900, behavior: 'smooth' } ] ],
		],
		[
			'not under a bot reply, which is read from its start',
			{ chat: { messages: [ userMessage, botReply ], status: 'loaded' } },
			[],
		],
	] )(
		'follows the chat to its end as it grows, %s',
		async ( _where, context, expectedScrolls ) => {
			const { chat } = renderInChat( context );

			chat.append( document.createElement( 'button' ) );
			await act( async () => {} );

			expect( vi.mocked( chat.scrollTo ).mock.calls ).toEqual( expectedScrolls );
		}
	);

	/**
	 * Regression WOOPUBR-2432: a bot reply that arrived with the routing step scrolled to its own start,
	 * which pushed the step below the chat's view.
	 */
	it( "doesn't scroll to the latest message while a routing step waits", () => {
		const { chat, rerender } = renderInChat( {
			chat: { messages: [ userMessage ], status: 'sending' },
		} );
		const botReplyElement = Object.assign( document.createElement( 'div' ), {
			className: 'odie-chatbox-message',
			scrollIntoView: vi.fn(),
		} );
		chat.append( botReplyElement );

		mockContext = {
			chat: { messages: [ userMessage, botReply ], status: 'loaded' },
			humanSupportRouting: {} as HumanSupportRouting,
			pendingHumanSupportRequest: {} as HumanSupportRequest,
		};
		rerender();
		act( () => vi.runAllTimers() );

		expect( botReplyElement.scrollIntoView ).not.toHaveBeenCalled();
	} );
} );
