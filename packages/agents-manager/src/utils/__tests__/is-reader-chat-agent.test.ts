import {
	READER_CHAT_AGENT_IDS,
	isReaderChatAgent,
	isReaderChatHost,
} from '../is-reader-chat-agent';

describe( 'READER_CHAT_AGENT_IDS', () => {
	it( "includes 'reader-chat'", () => {
		expect( READER_CHAT_AGENT_IDS ).toContain( 'reader-chat' );
	} );

	it( "includes 'p2-reader-chat'", () => {
		expect( READER_CHAT_AGENT_IDS ).toContain( 'p2-reader-chat' );
	} );
} );

describe( 'isReaderChatAgent', () => {
	it( "returns `true` for 'reader-chat'", () => {
		expect( isReaderChatAgent( 'reader-chat' ) ).toBe( true );
	} );

	it( "returns `true` for 'p2-reader-chat'", () => {
		expect( isReaderChatAgent( 'p2-reader-chat' ) ).toBe( true );
	} );

	it( "returns `false` for 'orchestrator'", () => {
		expect( isReaderChatAgent( 'orchestrator' ) ).toBe( false );
	} );

	it( 'returns `false` for `undefined`', () => {
		expect( isReaderChatAgent( undefined ) ).toBe( false );
	} );

	it( 'returns `false` for an empty string', () => {
		expect( isReaderChatAgent( '' ) ).toBe( false );
	} );
} );

describe( 'isReaderChatHost', () => {
	afterEach( () => {
		delete ( window as { agentsManagerData?: unknown } ).agentsManagerData;
	} );

	it( "returns `true` when `window.agentsManagerData.agentId` is 'reader-chat'", () => {
		Object.assign( window, { agentsManagerData: { agentId: 'reader-chat' } } );
		expect( isReaderChatHost() ).toBe( true );
	} );

	it( "returns `true` when `window.agentsManagerData.agentId` is 'p2-reader-chat'", () => {
		Object.assign( window, { agentsManagerData: { agentId: 'p2-reader-chat' } } );
		expect( isReaderChatHost() ).toBe( true );
	} );

	it( "returns `false` when `window.agentsManagerData.agentId` is 'orchestrator'", () => {
		Object.assign( window, { agentsManagerData: { agentId: 'orchestrator' } } );
		expect( isReaderChatHost() ).toBe( false );
	} );

	it( 'returns `false` when `agentsManagerData` is missing', () => {
		Object.assign( window, { agentsManagerData: undefined } );
		expect( isReaderChatHost() ).toBe( false );
	} );
} );
