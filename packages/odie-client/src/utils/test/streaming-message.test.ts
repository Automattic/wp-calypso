import { withStreamingMessage, withoutStreamingMessage } from '../streaming-message';
import type { Chat } from '../../types';

const chat = ( overrides = {} ) =>
	( {
		provider: 'odie',
		status: 'sending',
		messages: [ { content: 'Hi', role: 'user', type: 'message' } ],
		...overrides,
	} ) as Chat;

describe( 'withStreamingMessage', () => {
	it( 'keeps one partial reply, with the latest text', () => {
		const updated = withStreamingMessage( withStreamingMessage( chat(), 'A', 'id' ), 'A B', 'id' );

		expect( updated.messages.map( ( { content } ) => content ) ).toEqual( [ 'Hi', 'A B' ] );
		expect( withoutStreamingMessage( updated.messages ) ).toEqual( chat().messages );
	} );

	it.each( [ { status: 'loaded' }, { provider: 'zendesk' } ] )(
		'leaves a chat that is not waiting for the bot alone: %o',
		( overrides ) => {
			const otherChat = chat( overrides );

			expect( withStreamingMessage( otherChat, 'A', 'id' ) ).toBe( otherChat );
		}
	);
} );
