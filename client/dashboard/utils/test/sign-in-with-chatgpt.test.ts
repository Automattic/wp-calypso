import config from '@automattic/calypso-config';
import { shouldShowSignInWithChatGPT } from '../sign-in-with-chatgpt';

describe( 'shouldShowSignInWithChatGPT', () => {
	beforeEach( () => config.enable( 'sign-in-with-chatgpt' ) );
	afterEach( () => config.disable( 'sign-in-with-chatgpt' ) );

	test.each( [
		[ 'signin_chatgpt=1', { signin_chatgpt: '1' }, true ],
		[ 'a return from ChatGPT', { service: 'chatgpt', code: 'HC' }, true ],
		[ 'no query', null, false ],
		[ 'an empty query', {}, false ],
		[ 'signin_chatgpt=0', { signin_chatgpt: '0' }, false ],
		[ 'only the Claude parameter', { signin_claude: '1' }, false ],
		[ 'a return from Claude', { service: 'claude' }, false ],
	] )( 'with %s', ( name, query, expected ) => {
		expect( shouldShowSignInWithChatGPT( query ) ).toBe( expected );
	} );

	test( 'shows when only the initial query has the parameter', () => {
		expect( shouldShowSignInWithChatGPT( {}, { signin_chatgpt: '1' } ) ).toBe( true );
	} );

	test( 'stays hidden when the feature is off', () => {
		config.disable( 'sign-in-with-chatgpt' );

		expect( shouldShowSignInWithChatGPT( { signin_chatgpt: '1' } ) ).toBe( false );
		expect( shouldShowSignInWithChatGPT( { service: 'chatgpt' } ) ).toBe( false );
	} );
} );
