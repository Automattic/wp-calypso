import { renderHook, act } from '@testing-library/react';
import { type Mock, vi } from 'vitest';
import { useSendMessageHandler } from '../use-send-message-handler';
import type { Chat, Message } from '../../../types';

vi.mock( 'smooch', () => ( {
	default: { stopTyping: vi.fn() },
} ) );

const userMessage = ( content: string ): Message =>
	( { content, role: 'user', type: 'message' } ) as Message;
const botMessage = ( content: string ): Message =>
	( { content, role: 'bot', type: 'message' } ) as Message;

function makeChat( { provider = 'odie', messages = [] as Message[] } = {} ) {
	return { provider, messages, conversationId: null } as unknown as Chat;
}

function setup( chat: Chat ) {
	const trackEvent = vi.fn();
	const sendMessage = vi.fn().mockResolvedValue( undefined );
	const textareaRef = { current: { focus: vi.fn() } };

	const { result } = renderHook( () =>
		useSendMessageHandler( {
			inputValue: 'How do I add a domain?',
			setInputValue: vi.fn(),
			hasAttachments: false,
			isChatBusy: false,
			chat,
			sendAttachments: vi.fn(),
			uploadFilesToAgent: vi.fn().mockResolvedValue( [] ),
			textareaRef: textareaRef as unknown as React.RefObject< HTMLTextAreaElement >,
			trackEvent,
			sendMessage,
		} )
	);

	return { send: result.current, trackEvent };
}

const startEvents = ( trackEvent: Mock ) =>
	trackEvent.mock.calls.filter( ( [ name ] ) => name === 'chat_conversation_start' );

describe( 'useSendMessageHandler conversation start tracking', () => {
	it( 'records a conversation start on the first user message', async () => {
		const { send, trackEvent } = setup( makeChat() );

		await act( async () => {
			await send();
		} );

		expect( startEvents( trackEvent ) ).toHaveLength( 1 );
		expect( trackEvent ).toHaveBeenCalledWith( 'chat_conversation_start', {
			message_length: 'How do I add a domain?'.length,
			provider: 'odie',
		} );
	} );

	it( 'still records a start when only the bot has spoken', async () => {
		const { send, trackEvent } = setup( makeChat( { messages: [ botMessage( 'Hi there' ) ] } ) );

		await act( async () => {
			await send();
		} );

		expect( startEvents( trackEvent ) ).toHaveLength( 1 );
	} );

	it( 'does not record a start on a follow-up message', async () => {
		const { send, trackEvent } = setup(
			makeChat( { messages: [ userMessage( 'First' ), botMessage( 'Answer' ) ] } )
		);

		await act( async () => {
			await send();
		} );

		expect( startEvents( trackEvent ) ).toHaveLength( 0 );
	} );

	it( 'records a start on the first message to a human, after the AI chat', async () => {
		const { send, trackEvent } = setup(
			makeChat( {
				provider: 'zendesk',
				messages: [ userMessage( 'Can I talk to a human?' ), botMessage( 'Sure' ) ],
			} )
		);

		await act( async () => {
			await send();
		} );

		expect( trackEvent ).toHaveBeenCalledWith( 'chat_conversation_start', {
			message_length: 'How do I add a domain?'.length,
			provider: 'zendesk',
		} );
	} );

	it( 'does not record a start on a follow-up message to a human', async () => {
		const { send, trackEvent } = setup(
			makeChat( {
				provider: 'zendesk',
				messages: [ { ...userMessage( 'My card was declined' ), id: 'smooch-1' } ],
			} )
		);

		await act( async () => {
			await send();
		} );

		expect( startEvents( trackEvent ) ).toHaveLength( 0 );
	} );

	it( 'always records the message send event alongside the start', async () => {
		const { send, trackEvent } = setup( makeChat() );

		await act( async () => {
			await send();
		} );

		expect( trackEvent ).toHaveBeenCalledWith( 'chat_message_action_send', {
			message_length: 'How do I add a domain?'.length,
			provider: 'odie',
		} );
	} );
} );

describe( 'useSendMessageHandler – files for the AI', () => {
	const files = [ { name: 'status.txt', uri: 'chat-attachment:1/status.txt' } ];

	const setupWithFiles = ( uploaded: typeof files | null = files ) => {
		let finishUpload = () => {};
		const props = {
			inputValue: 'Read my file',
			setInputValue: vi.fn(),
			hasAttachments: true,
			isChatBusy: false,
			chat: { ...makeChat(), odieId: 1 },
			sendAttachments: vi.fn(),
			uploadFilesToAgent: vi.fn(
				() =>
					new Promise< typeof files | null >( ( resolve ) => {
						finishUpload = () => resolve( uploaded );
					} )
			),
			textareaRef: { current: null },
			trackEvent: vi.fn(),
			sendMessage: vi.fn().mockResolvedValue( undefined ),
		};
		const hook = renderHook( ( hookProps ) => useSendMessageHandler( hookProps ), {
			initialProps: props,
		} );
		return { ...hook, props, finishUpload: () => finishUpload() };
	};

	it( 'sends the message with its files, and keeps what was written during the upload', async () => {
		const { result, props, finishUpload } = setupWithFiles();

		await act( async () => {
			const sent = result.current();
			finishUpload();
			await sent;
		} );

		expect( props.sendMessage ).toHaveBeenCalledWith(
			expect.objectContaining( {
				content: 'Read my file',
				context: { site_id: null, file_parts: files },
			} )
		);
		const updateInput = props.setInputValue.mock.calls[ 0 ][ 0 ];
		expect( updateInput( 'Read my file' ) ).toBe( '' );
		expect( updateInput( 'Something new' ) ).toBe( 'Something new' );
	} );

	it( 'sends nothing when the user opens another chat during the upload', async () => {
		const { result, rerender, props, finishUpload } = setupWithFiles();

		const sent = result.current();
		rerender( { ...props, chat: { ...props.chat, odieId: 2 } } );
		await act( async () => {
			finishUpload();
			await sent;
		} );

		expect( props.sendMessage ).not.toHaveBeenCalled();
	} );

	it( 'keeps the message when the upload fails', async () => {
		const { result, props, finishUpload } = setupWithFiles( null );

		await act( async () => {
			const sent = result.current();
			finishUpload();
			await sent;
		} );

		expect( props.sendMessage ).not.toHaveBeenCalled();
		expect( props.setInputValue ).not.toHaveBeenCalled();
	} );
} );
