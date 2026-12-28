import { canConfirmSubscriptionWithoutLogin } from '../confirm-subscription';

const query = '?key=a-key&email=bob%40example.com&activate=abc123';

describe( 'canConfirmSubscriptionWithoutLogin', () => {
	it( 'allows a non-paywall confirmation link', () => {
		expect(
			canConfirmSubscriptionWithoutLogin( `https://subscribe.wordpress.com/${ query }` )
		).toBe( true );
	} );

	it.each( [
		[ 'a lookalike host', `https://subscribe.wordpress.com.example.com/${ query }` ],
		[ 'a custom port', `https://subscribe.wordpress.com:8443/${ query }` ],
		[ 'a username', `https://bob@subscribe.wordpress.com/${ query }` ],
		[ 'another path', `https://subscribe.wordpress.com/other/${ query }` ],
		[ 'no activate code', 'https://subscribe.wordpress.com/?key=a-key&email=bob%40example.com' ],
		[ 'no key', 'https://subscribe.wordpress.com/?email=bob%40example.com&activate=abc123' ],
		[ 'no email', 'https://subscribe.wordpress.com/?key=a-key&activate=abc123' ],
		[ 'a paywall block source', `https://subscribe.wordpress.com/${ query }&source=paywall_block` ],
	] )( 'rejects a link with %s', ( _, url ) => {
		expect( canConfirmSubscriptionWithoutLogin( url ) ).toBe( false );
	} );
} );
