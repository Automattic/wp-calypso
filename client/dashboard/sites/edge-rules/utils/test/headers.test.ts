import { getHeaderRisks } from '../headers';

describe( 'getHeaderRisks', () => {
	test.each( [
		[ 'managed.request_header', 'set', 'X-Forwarded-Proto', [ 'X-Forwarded-Proto' ] ],
		[ 'managed.request_header', 'set', 'Cache-Control', [] ],
		[ 'managed.response_header', 'set', 'cache-control', [ 'cache-control' ] ],
		[ 'managed.response_header', 'set', 'X-Robots-Tag', [] ],
		[
			'managed.response_header',
			'remove',
			'X-Powered-By, Set-Cookie, X-Frame-Options',
			[ 'X-Frame-Options', 'Set-Cookie' ],
		],
	] )( 'for %s, %s %s names %j', ( ruleKey, operation, header, expected ) => {
		const risks = getHeaderRisks( { ruleKey, operation, header } );

		expect( risks.headers ).toEqual( expected );
		expect( risks.warnings ).toHaveLength( expected.length );
	} );

	test( 'says once that removing a header the edge adds later has no effect', () => {
		const risks = getHeaderRisks( {
			ruleKey: 'managed.response_header',
			operation: 'remove',
			header: 'Strict-Transport-Security',
		} );

		expect( risks.headers ).toEqual( [ 'Strict-Transport-Security' ] );
		expect( risks.warnings ).toEqual( [ expect.stringContaining( 'no effect' ) ] );
	} );
} );
