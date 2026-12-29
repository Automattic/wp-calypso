import { getHeaderRisks } from '../headers';

describe( 'getHeaderRisks', () => {
	test.each( [
		[ 'managed.request_header', 'set', 'X-Forwarded-Proto', [ 'X-Forwarded-Proto' ] ],
		[ 'managed.request_header', 'set', 'Cache-Control', [] ],
		[ 'managed.response_header', 'set', 'cache-control', [ 'cache-control' ] ],
		[ 'managed.response_header', 'set', 'X-Robots-Tag', [] ],
		[ 'managed.response_header', 'set', 'Set-Cookie', [] ],
		[
			'managed.response_header',
			'remove',
			'X-Powered-By, Set-Cookie, X-Frame-Options, Content-Type',
			[ 'X-Frame-Options', 'Set-Cookie' ],
		],
	] )( 'for %s, %s %s names %j', ( ruleKey, operation, header, expected ) => {
		const risks = getHeaderRisks( { ruleKey, operation, header } );

		expect( risks.map( ( { headers } ) => headers ) ).toEqual(
			expected.map( ( name ) => [ name ] )
		);
	} );

	test( 'says once that removing a header the edge adds later has no effect', () => {
		const risks = getHeaderRisks( {
			ruleKey: 'managed.response_header',
			operation: 'remove',
			header: 'Strict-Transport-Security',
		} );

		expect( risks ).toEqual( [
			{
				headers: [ 'Strict-Transport-Security' ],
				warning: expect.stringContaining( 'no effect' ),
			},
		] );
	} );
} );
