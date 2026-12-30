import { getSuggestedReplies } from '../get-suggested-replies';
import type { Chat } from '../../types';

const chat = ( suggestions: unknown, overrides = {}, message = {} ) =>
	( {
		provider: 'odie',
		status: 'loaded',
		messages: [ { role: 'bot', context: { suggestions }, ...message } ],
		...overrides,
	} ) as Chat;

describe( 'getSuggestedReplies', () => {
	it( 'accepts strings and objects', () => {
		expect(
			getSuggestedReplies( chat( [ 'Yes', { label: 'No', prompt: 'No, thanks' } ] ) )
		).toEqual( [
			{ id: 'suggested-reply-0', label: 'Yes', prompt: 'Yes' },
			{ id: 'suggested-reply-1', label: 'No', prompt: 'No, thanks' },
		] );
	} );

	it( 'drops what is not a suggestion, and shows three at most', () => {
		const suggestions = [ null, 1, '', { label: {} }, 'a', 'b', 'c', 'd' ];

		expect( getSuggestedReplies( chat( suggestions ) ).map( ( { label } ) => label ) ).toEqual( [
			'a',
			'b',
			'c',
		] );
	} );

	it.each( [
		[ 'nothing is suggested', chat( undefined ) ],
		[ 'the bot is replying', chat( [ 'Yes' ], { status: 'sending' } ) ],
		[ 'the chat is with a person', chat( [ 'Yes' ], { provider: 'zendesk' } ) ],
		[ 'the user wrote last', chat( [ 'Yes' ], {}, { role: 'user' } ) ],
		[
			'the bot hands over to a person',
			chat(
				[],
				{},
				{
					context: { suggestions: [ 'Yes' ], flags: { forward_to_human_support: true } },
				}
			),
		],
	] )( 'is empty when %s', ( _name, value ) => {
		expect( getSuggestedReplies( value ) ).toEqual( [] );
	} );
} );
