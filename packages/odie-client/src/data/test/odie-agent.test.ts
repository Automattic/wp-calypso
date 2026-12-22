import apiFetch from '@wordpress/api-fetch';
import { type Mock, vi } from 'vitest';
import wpcomRequest from 'wpcom-proxy-request';
import {
	canUseAgent,
	clearAgentTokens,
	getAgentToken,
	sendAgentMessage,
	uploadAgentFiles,
} from '../odie-agent';
import { fetchOdieChat } from '../use-odie-chat';

let mockCanAccessWpcomApis = true;

vi.mock( '@wordpress/api-fetch', () => ( { default: vi.fn() } ) );

vi.mock( 'wpcom-proxy-request', () => ( {
	default: vi.fn(),
	canAccessWpcomApis: () => mockCanAccessWpcomApis,
} ) );

vi.mock( '../use-odie-chat', () => ( { fetchOdieChat: vi.fn() } ) );

// The events have the shape the production endpoint sends.
const delta = ( content: string ) => ( {
	jsonrpc: '2.0',
	method: 'message/delta',
	params: { id: 'task-1', delta: { type: 'delta', deltaType: 'content', content } },
} );

const status = ( state: string, parts: object[], isFinal = true ) => ( {
	jsonrpc: '2.0',
	id: 'req-1',
	result: {
		type: 'TaskStatusUpdateEvent',
		taskId: 'task-1',
		sessionId: 'session-1',
		status: {
			state,
			final: isFinal,
			message: { kind: 'message', role: 'agent', messageId: '64001414', parts },
		},
	},
} );

const completed = status( 'completed', [
	{ type: 'text', text: 'Hello there' },
	{
		type: 'data',
		data: { flags: { forward_to_human_support: true }, sources: [ { title: 'Plans' } ] },
	},
] );

const mockStream = ( ...events: object[] ) => {
	const fetchMock = vi.fn().mockResolvedValue(
		new Response( events.map( ( event ) => `data: ${ JSON.stringify( event ) }\n\n` ).join( '' ), {
			headers: { 'Content-Type': 'text/event-stream' },
		} )
	);
	vi.stubGlobal( 'fetch', fetchMock );
	return fetchMock;
};

const send = ( overrides = {} ) =>
	sendAgentMessage( {
		token: 'token',
		botSlug: 'wpcom-workflow-support_chat',
		text: 'Hi',
		context: { selectedSiteId: 1 },
		onText: () => {},
		...overrides,
	} );

beforeEach( () => {
	vi.clearAllMocks();
	mockCanAccessWpcomApis = true;
	clearAgentTokens();
	( fetchOdieChat as Mock ).mockResolvedValue( { odieId: 5 } );
} );

afterEach( () => {
	vi.unstubAllGlobals();
} );

describe( 'sendAgentMessage', () => {
	it( 'streams the text, then resolves to what /odie/chat returns', async () => {
		const encoder = new TextEncoder();
		// The stream starts with the request, so loading the client first doesn't use up its delays.
		const createStream = () =>
			new ReadableStream( {
				async start( controller ) {
					for ( const event of [ delta( 'Hello' ), delta( ' there' ), completed ] ) {
						controller.enqueue( encoder.encode( `data: ${ JSON.stringify( event ) }\n\n` ) );
						await new Promise( ( resolve ) => setTimeout( resolve, 150 ) );
					}
					controller.close();
				},
			} );
		vi.stubGlobal(
			'fetch',
			vi.fn( async () => new Response( createStream() ) )
		);
		const onText = vi.fn();

		const chat = await send( { onText } );

		expect( onText.mock.calls[ 0 ] ).toEqual( [ 'Hello' ] );
		expect( onText.mock.calls.at( -1 ) ).toEqual( [ 'Hello there' ] );
		expect( chat ).toMatchObject( {
			chat_id: 5,
			session_id: 'session-1',
			messages: [
				{
					message_id: 64001414,
					content: 'Hello there',
					role: 'bot',
					context: {
						flags: { forward_to_human_support: true },
						sources: [ { title: 'Plans' } ],
					},
				},
			],
		} );
	} );

	it( 'shows the whole text when the stream ends, and nothing after it', async () => {
		mockStream( delta( 'Hello' ), delta( ' there' ), completed );
		const onText = vi.fn();

		await send( { onText } );
		await new Promise( ( resolve ) => setTimeout( resolve, 150 ) );

		expect( onText.mock.calls ).toEqual( [ [ 'Hello there' ] ] );
	} );

	it( 'does not show a reply that did not stream', async () => {
		mockStream( completed );
		const onText = vi.fn();

		await send( { onText } );

		expect( onText ).not.toHaveBeenCalled();
	} );

	it( 'sends the session, version, context and files', async () => {
		const fetchMock = mockStream( completed );
		const file = { name: 'a.txt', mimeType: 'text/plain', uri: 'chat-attachment:1/a.txt' };

		await send( { sessionId: 'session-1', odieId: 5, version: '7.1.50', files: [ file ] } );

		const [ url, request ] = fetchMock.mock.calls[ 0 ];
		const body = JSON.parse( request.body );
		expect( url ).toBe(
			'https://public-api.wordpress.com/wpcom/v2/ai/agent/wpcom-workflow-support_chat'
		);
		expect( request.headers.Authorization ).toBe( 'Bearer token' );
		expect( body ).toMatchObject( { method: 'message/stream', tokenStreaming: true } );
		expect( body.params.sessionId ).toBe( 'session-1' );
		expect( body.params.message.parts ).toEqual( [
			expect.objectContaining( { type: 'text', text: 'Hi' } ),
			{ type: 'file', file },
			expect.objectContaining( {
				type: 'data',
				data: {
					clientContext: {
						selectedSiteId: 1,
						surface: 'help-center',
						constructorArguments: { version: '7.1.50' },
					},
				},
			} ),
		] );
		// The chat ID is known already.
		expect( fetchOdieChat ).not.toHaveBeenCalled();
	} );

	it( 'uses the chat ID from the server without a lookup', async () => {
		mockStream( { ...completed, result: { ...completed.result, chatId: 7 } } );

		expect( await send() ).toMatchObject( { chat_id: 7 } );
		expect( fetchOdieChat ).not.toHaveBeenCalled();
	} );

	it( 'uses the new chat ID when the server starts another chat', async () => {
		mockStream( { ...completed, result: { ...completed.result, chatId: 7 } } );

		expect( await send( { odieId: 5, sessionId: 'gone' } ) ).toMatchObject( {
			chat_id: 7,
			session_id: 'session-1',
		} );
	} );

	it( 'sends nothing that identifies the user in a logged-out chat', async () => {
		const fetchMock = mockStream( completed );

		expect( await send( { token: null } ) ).toMatchObject( { chat_id: null } );

		const request = fetchMock.mock.calls[ 0 ][ 1 ];
		expect( request.headers ).not.toHaveProperty( 'Authorization' );
		expect( request.credentials ).toBe( 'omit' );
		expect( fetchOdieChat ).not.toHaveBeenCalled();
	} );

	it( 'does not look the chat ID up through the Help Center proxy', async () => {
		mockCanAccessWpcomApis = false;
		mockStream( completed );

		expect( await send() ).toMatchObject( { chat_id: null } );
		expect( fetchOdieChat ).not.toHaveBeenCalled();
	} );

	it( 'keeps the reply when the chat ID lookup fails', async () => {
		mockStream( completed );
		( fetchOdieChat as Mock ).mockRejectedValue( new Error( '500' ) );

		expect( await send() ).toMatchObject( {
			chat_id: null,
			session_id: 'session-1',
			messages: [ { content: 'Hello there' } ],
		} );
	} );

	it.each( [
		[ 'ends early', [ delta( 'Hel' ) ] ],
		[ 'fails', [ status( 'failed', [ { type: 'text', text: 'Server error' } ] ) ] ],
		[ 'asks for input the Help Center cannot give', [ status( 'input-required', [] ) ] ],
	] )( 'throws when the stream %s', async ( _name, events ) => {
		mockStream( ...events );

		await expect( send() ).rejects.toThrow();
	} );

	it( 'reports a rate limit by its status', async () => {
		vi.stubGlobal( 'fetch', vi.fn().mockResolvedValue( new Response( '', { status: 429 } ) ) );

		await expect( send() ).rejects.toThrow( '429' );
	} );
} );

describe( 'getAgentToken', () => {
	it( 'caches the token for its user only', async () => {
		( wpcomRequest as unknown as Mock )
			.mockResolvedValueOnce( { token: 'one' } )
			.mockResolvedValueOnce( { token: 'two' } );

		expect( await getAgentToken( 1 ) ).toBe( 'one' );
		expect( await getAgentToken( 1 ) ).toBe( 'one' );
		expect( await getAgentToken( 2 ) ).toBe( 'two' );
	} );

	it( 'asks Jetpack for the token without direct access to the WordPress.com API', async () => {
		mockCanAccessWpcomApis = false;
		( apiFetch as unknown as Mock ).mockResolvedValue( { token: 'jetpack' } );

		expect( await getAgentToken( 1 ) ).toBe( 'jetpack' );
		expect( apiFetch ).toHaveBeenCalledWith( {
			method: 'POST',
			path: '/jetpack/v4/jetpack-ai-jwt',
		} );
		expect( wpcomRequest ).not.toHaveBeenCalled();
	} );

	it( 'resolves to null when Jetpack refuses the token', async () => {
		mockCanAccessWpcomApis = false;
		( apiFetch as unknown as Mock ).mockRejectedValue( { code: 'rest_forbidden' } );

		expect( await getAgentToken( 1 ) ).toBeNull();
	} );

	it( 'resolves to null when the request fails', async () => {
		( wpcomRequest as unknown as Mock ).mockRejectedValue( new Error( '403' ) );

		expect( await getAgentToken( 1 ) ).toBeNull();
	} );
} );

describe( 'canUseAgent', () => {
	const newChat = {
		isEnabled: true,
		isLoggedOutSession: false,
		botSlug: 'wpcom-workflow-support_chat',
		odieId: null,
		chat: { odieId: null },
		hasExternalChat: false,
	};

	it.each( [
		[ 'a new chat', {}, true ],
		[ 'a known session', { odieId: '5', chat: { odieId: 5, sessionId: 's' } }, true ],
		[ 'the flag being off', { isEnabled: false }, false ],
		[ 'an external chat', { hasExternalChat: true }, false ],
		[ 'a legacy bot', { botSlug: 'wpcom-support-chat' }, false ],
		[ 'an unknown session', { odieId: '5', chat: { odieId: 5 } }, false ],
		[ "another chat's session", { odieId: '5', chat: { odieId: 4, sessionId: 's' } }, false ],
	] )( 'with %s', ( _name, overrides, expected ) => {
		expect( canUseAgent( { ...newChat, ...overrides } ) ).toBe( expected );
	} );

	it.each( [
		[ 'a logged-in chat', false, true ],
		[ 'a logged-out chat', true, false ],
	] )( 'with %s through the Help Center proxy', ( _name, isLoggedOutSession, expected ) => {
		mockCanAccessWpcomApis = false;

		expect( canUseAgent( { ...newChat, isLoggedOutSession } ) ).toBe( expected );
	} );
} );

describe( 'uploadAgentFiles', () => {
	const file = new File( [ 'log' ], 'my status.txt', { type: 'text/plain' } );

	beforeEach( () => {
		( wpcomRequest as unknown as Mock ).mockResolvedValue( {
			token: 'upload-token',
			collection_id: 'chat-attachment:1',
		} );
	} );

	it( 'refers to a file by the name the server gave it', async () => {
		const fetchMock = vi
			.fn()
			.mockResolvedValue( new Response( JSON.stringify( { filename: 'my-status.txt' } ) ) );
		vi.stubGlobal( 'fetch', fetchMock );

		expect( await uploadAgentFiles( [ file ] ) ).toEqual( [
			{
				name: 'my status.txt',
				mimeType: 'text/plain',
				uri: 'chat-attachment:1/my-status.txt',
			},
		] );
		expect( fetchMock.mock.calls[ 0 ][ 1 ] ).toMatchObject( {
			headers: { Authorization: 'Bearer upload-token' },
			credentials: 'omit',
		} );
	} );

	it( 'rejects when the server turns a file down', async () => {
		vi.stubGlobal( 'fetch', vi.fn().mockResolvedValue( new Response( '', { status: 413 } ) ) );

		await expect( uploadAgentFiles( [ file ] ) ).rejects.toThrow( '413' );
	} );
} );
