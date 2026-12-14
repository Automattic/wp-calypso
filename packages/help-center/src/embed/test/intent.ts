import { readEmbedIntent } from '../intent';

const DOC = 'https://wordpress.com/support/domains/';

describe( 'readEmbedIntent', () => {
	it.each( [
		[ 'a support doc', { link: DOC }, { link: DOC } ],
		[ 'a support doc by its post', { link: DOC, postId: '12' }, { link: DOC, postId: 12 } ],
		[ 'a support doc whose post ID is no ID', { link: DOC, postId: -1 }, { link: DOC } ],
		[ 'the chat', { chat: true }, { chat: true } ],
		[ 'a support doc rather than the chat', { link: DOC, chat: true }, { link: DOC } ],
		[ 'nothing for a link that is no support doc', { link: 'https://wordpress.com/me' }, {} ],
		// A route could start a chat or write a message.
		[ 'nothing for a route', { route: '/odie?query=hi', chat: '/odie?query=hi' }, {} ],
		[ 'nothing without an intent', undefined, {} ],
	] )( 'opens %s', ( _, intent, expected ) => {
		expect( readEmbedIntent( intent ) ).toEqual( expected );
	} );
} );
