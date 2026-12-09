import { getRouteName } from '../bilmur-spa';

describe( 'getRouteName', () => {
	it.each( [
		[ '/log-in', '/log-in' ],
		[ '/log-in/fr', '/log-in' ],
		[ '/log-in/jetpack/authenticator/pt-br', '/log-in/jetpack/authenticator' ],
		[ '/log-in/link/use', '/log-in/link/use' ],
		[ '/start/user', 'unknown' ],
	] )( 'names a navigation to %s "%s"', ( pathname, routeName ) => {
		expect( getRouteName( pathname ) ).toBe( routeName );
	} );
} );
