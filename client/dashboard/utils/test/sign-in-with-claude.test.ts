import config from '@automattic/calypso-config';
import { shouldShowSignInWithClaude } from '../sign-in-with-claude';

describe( 'shouldShowSignInWithClaude', () => {
	beforeEach( () => config.enable( 'sign-in-with-claude' ) );
	afterEach( () => config.disable( 'sign-in-with-claude' ) );

	test.each( [
		[ 'signin_claude=1', { signin_claude: '1' }, true ],
		[ 'idp_hint=claude', { idp_hint: 'claude' }, true ],
		[ 'a return from Claude', { service: 'claude', code: 'HC' }, true ],
		[ 'no query', null, false ],
		[ 'signin_claude=0', { signin_claude: '0' }, false ],
		[ 'another provider hint', { idp_hint: 'google' }, false ],
		[ 'a return from GitHub', { service: 'github' }, false ],
	] )( 'with %s', ( name, query, expected ) => {
		expect( shouldShowSignInWithClaude( query ) ).toBe( expected );
	} );

	test( 'stays hidden when the feature is off', () => {
		config.disable( 'sign-in-with-claude' );

		expect( shouldShowSignInWithClaude( { signin_claude: '1' } ) ).toBe( false );
	} );
} );
