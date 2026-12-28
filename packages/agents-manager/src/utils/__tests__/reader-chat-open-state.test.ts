import { saveReaderChatOpenState, wasReaderChatLeftOpen } from '../reader-chat-open-state';

describe( 'reader chat open state', () => {
	afterEach( () => {
		vi.restoreAllMocks();
		sessionStorage.clear();
	} );

	it( 'remembers an open chat per agent until it is closed', () => {
		saveReaderChatOpenState( 'reader-chat', true );

		expect( wasReaderChatLeftOpen( 'reader-chat' ) ).toBe( true );
		expect( wasReaderChatLeftOpen( 'p2-reader-chat' ) ).toBe( false );

		saveReaderChatOpenState( 'reader-chat', false );

		expect( wasReaderChatLeftOpen( 'reader-chat' ) ).toBe( false );
	} );

	it( 'reads as closed when storage is blocked', () => {
		vi.spyOn( Storage.prototype, 'getItem' ).mockImplementation( () => {
			throw new Error( 'blocked' );
		} );

		expect( wasReaderChatLeftOpen( 'reader-chat' ) ).toBe( false );
	} );
} );
