import { getLockoutRisk } from '../lockout';
import { STARTS_WITH_ANY_OP, createCondition, getDefaultFormData } from '../rule-form';
import type { ConditionDraft } from '../rule-form';

const visitor = { ip: '203.0.113.10', country: 'PL' };

const fence = ( conditions: ConditionDraft[], action = 'block' ) => ( {
	...getDefaultFormData( 'managed.security_fence' ),
	action,
	conditions,
} );

const country = ( value: string, fields: Partial< ConditionDraft > = {} ) =>
	createCondition( { field: 'geo.country', op: 'in', value, ...fields } );

const ip = ( value: string, fields: Partial< ConditionDraft > = {} ) =>
	createCondition( { field: 'ip.src', op: 'in_cidr', value, ...fields } );

const network = ( value: string ) => createCondition( { field: 'geo.asn', op: 'in', value } );

const path = ( value: string, fields: Partial< ConditionDraft > = {} ) =>
	createCondition( { field: 'http.path', op: 'starts_with', value, ...fields } );

describe( 'getLockoutRisk', () => {
	test.each( [
		[ 'blocks your country', [ country( 'pl, DE' ) ], 'match' ],
		[ 'blocks another country', [ country( 'CN, RU' ) ], null ],
		[ 'blocks every country but yours', [ country( 'PL', { negate: true } ) ], null ],
		[ 'blocks every country but others', [ country( 'CN', { negate: true } ) ], 'match' ],
		[ 'blocks your IP range', [ ip( '203.0.113.0/24' ) ], 'match' ],
		[ 'blocks another IP range', [ ip( '198.51.100.0/24' ) ], null ],
		[ 'blocks your IP address with eq', [ ip( '203.0.113.10', { op: 'eq' } ) ], 'match' ],
		[ 'blocks every IP but yours, with neq', [ ip( '203.0.113.10', { op: 'neq' } ) ], null ],
		[ 'narrows your country to one path', [ country( 'PL' ), path( '/wp-admin' ) ], 'match' ],
		[
			'blocks your country except your IP',
			[ country( 'PL' ), ip( '203.0.113.10', { op: 'eq', negate: true } ) ],
			null,
		],
		[ 'matches only on the path', [ path( '/xmlrpc.php' ) ], null ],
		[
			'blocks everyone from WordPress admin',
			[
				path( '/wp-admin, /wp-login.php', { op: STARTS_WITH_ANY_OP } ),
				path( '/wp-admin/admin-ajax.php', { op: 'eq', negate: true } ),
			],
			'admin',
		],
		[ 'blocks everyone from the login page', [ path( '/wp-login.php', { op: 'eq' } ) ], 'admin' ],
		[ 'blocks WordPress admin with a pattern', [ path( '/wp-*', { op: 'wildcard' } ) ], 'admin' ],
		[ 'blocks everything but WordPress admin', [ path( '/wp-', { negate: true } ) ], null ],
		[ 'has an IP range it can’t read', [ ip( 'nope' ) ], 'unknown' ],
		[ 'blocks a network', [ network( '64496' ) ], 'unknown' ],
		[ 'blocks a network in your country', [ country( 'PL' ), network( '64496' ) ], 'unknown' ],
		[ 'blocks a network in another country', [ country( 'CN' ), network( '64496' ) ], null ],
	] )( 'a block rule that %s → %s', ( _, conditions, expected ) => {
		expect( getLockoutRisk( fence( conditions ), visitor ) ).toBe( expected );
	} );

	test( 'can’t tell when it doesn’t know where you are', () => {
		expect( getLockoutRisk( fence( [ country( 'CN' ) ] ), {} ) ).toBe( 'unknown' );
		expect( getLockoutRisk( fence( [ ip( '198.51.100.0/24' ) ] ), { country: 'PL' } ) ).toBe(
			'unknown'
		);
		expect(
			getLockoutRisk( fence( [ country( 'PL' ), ip( '198.51.100.0/24' ) ] ), { country: 'PL' } )
		).toBe( 'unknown' );
	} );

	test( 'rules you out when one condition is known not to match', () => {
		expect(
			getLockoutRisk( fence( [ country( 'CN' ), ip( '198.51.100.0/24' ) ] ), { country: 'PL' } )
		).toBeNull();
	} );

	test( 'doesn’t warn about a rule that only challenges', () => {
		expect( getLockoutRisk( fence( [ country( 'PL' ) ], 'challenge' ), visitor ) ).toBeNull();
	} );

	test( 'doesn’t warn about other rule types', () => {
		const allowlist = {
			...getDefaultFormData( 'managed.ip_allowlist' ),
			conditions: [ country( 'PL' ) ],
		};
		expect( getLockoutRisk( allowlist, visitor ) ).toBeNull();
	} );
} );
