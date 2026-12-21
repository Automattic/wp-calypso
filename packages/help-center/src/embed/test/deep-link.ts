import { getDeepLinkIntent } from '../deep-link';

describe( 'getDeepLinkIntent', () => {
	it.each( [
		[ '?help-center=home', {} ],
		[ '?page=jetpack&help-center=wapuu', { chat: true } ],
		// The message stays behind: a link can't write to support for the person.
		[ '?help-center=happiness-engineer&user-message=Refund+me', { chat: true } ],
		[
			'?help-center=subscribe-block',
			expect.objectContaining( { link: expect.stringContaining( '/blocks/subscribe-block/' ) } ),
		],
		[ '?help-center=something-else', undefined ],
		[ '', undefined ],
	] )( 'reads %s', ( search, expected ) => {
		expect( getDeepLinkIntent( search ) ).toEqual( expected );
	} );
} );
