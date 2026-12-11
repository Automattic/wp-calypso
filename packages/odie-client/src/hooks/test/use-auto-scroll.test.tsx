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
	context: { site_id: null, flags: { forward_to_human_support: true } },
};

// A reopened chat loads the bot's saved hand-off reply, which shows as the prompt.
const savedHandOffReply: Message = {
	content: 'Thanks for confirming.',
	role: 'bot',
	type: 'message',
	internal_message_id: '9c4915b9-1290-4fea-8641-28eec1724863',
	context: { site_id: null, flags: { forward_to_human_support: true } },
};

const promptWaits: MockContext = {
	chat: { messages: [ userMessage, ongoingConversationPrompt ], status: 'loaded' },
};
const routingStepWaits: MockContext = {
	chat: { messages: [ userMessage, botReply ], status: 'loaded' },
	humanSupportRouting: {} as HumanSupportRouting,
	pendingHumanSupportRequest: {} as HumanSupportRequest,
};

/** A chat with an earlier message, the latest message and, after them, room for a routing step. */
function renderInChat( context: MockContext ) {
	const chat = document.createElement( 'div' );
	const elements = {
		earlierMessage: Object.assign( document.createElement( 'div' ), {
			className: 'odie-chatbox-message',
		} ),
		latestMessage: Object.assign( document.createElement( 'div' ), {
			className: 'odie-chatbox-message',
			// jsdom doesn't scroll.
			scrollIntoView: vi.fn(),
		} ),
		routingStep: document.createElement( 'div' ),
	};
	chat.append( elements.earlierMessage, elements.latestMessage, elements.routingStep );
	Object.defineProperty( chat, 'scrollHeight', { value: 900 } );
	chat.scrollTo = vi.fn();
	mockContext = context;
	const { rerender } = renderHook( () => useAutoScroll( { current: chat }, true ) );
	return { chat, elements, rerender };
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
	 * and cards, appear after the chat has scrolled, and stayed below its view, also in a reopened
	 * chat. Copying an earlier message while one waited jumped to the chat's end.
	 */
	it.each< [ string, MockContext, 'earlierMessage' | 'latestMessage' | 'routingStep', unknown[] ] >(
		[
			[
				'when the ongoing-conversation prompt grows',
				promptWaits,
				'latestMessage',
				[ [ { top: 900, behavior: 'smooth' } ] ],
			],
			[
				"when a reopened chat's prompt grows",
				{ chat: { messages: [ userMessage, savedHandOffReply ], status: 'loaded' } },
				'latestMessage',
				[ [ { top: 900, behavior: 'smooth' } ] ],
			],
			[
				'when a routing step grows',
				routingStepWaits,
				'routingStep',
				[ [ { top: 900, behavior: 'smooth' } ] ],
			],
			[ 'not when an earlier message changes', promptWaits, 'earlierMessage', [] ],
			[
				'not when a bot reply grows, as it is read from its start',
				{ chat: { messages: [ userMessage, botReply ], status: 'loaded' } },
				'latestMessage',
				[],
			],
		]
	)( 'follows the chat to its end %s', async ( _when, context, changed, expectedScrolls ) => {
		const { chat, elements } = renderInChat( context );

		elements[ changed ].append( document.createElement( 'button' ) );
		await act( async () => {} );

		expect( vi.mocked( chat.scrollTo ).mock.calls ).toEqual( expectedScrolls );
	} );

	/**
	 * Regression WOOPUBR-2432: a bot reply that arrived with the routing step scrolled to its own start,
	 * which pushed the step below the chat's view.
	 */
	it( "doesn't scroll to the latest message while a routing step waits", () => {
		const { elements, rerender } = renderInChat( {
			chat: { messages: [ userMessage ], status: 'sending' },
		} );

		mockContext = routingStepWaits;
		rerender();
		act( () => vi.runAllTimers() );

		expect( elements.latestMessage.scrollIntoView ).not.toHaveBeenCalled();
	} );
} );
