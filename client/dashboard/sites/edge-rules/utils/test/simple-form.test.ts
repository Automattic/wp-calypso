import { getFormDataFromRule } from '../rule-form';
import { getSimpleForm } from '../simple-form';
import type { SimpleForm } from '../simple-form';
import type { EdgeRule } from '@automattic/api-core';

const path = ( op: string, value = '/shop/' ) => ( { field: 'http.path', op, value } );
const bot = ( value: string ) => ( { field: 'http.user_agent', op: 'contains', value } );

describe( 'getSimpleForm', () => {
	test.each< [ string, string, Record< string, unknown >[], SimpleForm | null ] >( [
		[ 'an exact path', 'managed.redirect', [ path( 'eq' ) ], 'redirect_old_url' ],
		[ 'the start of a path', 'managed.redirect', [ path( 'starts_with' ) ], null ],
		[ 'an exact path', 'managed.cache_bypass', [ path( 'eq' ) ], 'never_cache' ],
		[ 'the start of a path', 'managed.cache_bypass', [ path( 'starts_with' ) ], 'never_cache' ],
		[ 'part of a path', 'managed.cache_bypass', [ path( 'contains' ) ], null ],
		[
			'one country',
			'managed.security_fence',
			[ { field: 'geo.country', op: 'eq', value: 'PL' } ],
			'countries',
		],
		[
			'IP ranges',
			'managed.security_fence',
			[ { field: 'ip.src', op: 'in_cidr', values: [ '203.0.113.0/24' ] } ],
			'block_ips',
		],
		[ 'one bot', 'managed.security_fence', [ bot( 'AhrefsBot' ) ], 'block_bot' ],
		[
			'several bots',
			'managed.security_fence',
			[ { logic: 'any', conditions: [ bot( 'AhrefsBot' ), bot( 'SemrushBot' ) ] } ],
			'block_bot',
		],
		[ 'a name with a comma', 'managed.security_fence', [ bot( 'KHTML, like Gecko' ) ], null ],
		[
			'all countries but one',
			'managed.security_fence',
			[ { field: 'geo.country', op: 'in', values: [ 'PL' ], negate: true } ],
			null,
		],
		[
			'two conditions',
			'managed.security_fence',
			[ bot( 'AhrefsBot' ), { field: 'geo.country', op: 'in', values: [ 'PL' ] } ],
			null,
		],
		[ 'an exact path', 'managed.rewrite', [ path( 'eq' ) ], null ],
	] )( 'for %s in %s', ( _, rule_key, conditions, expected ) => {
		const rule: Partial< EdgeRule > = {
			rule_key,
			rule_definition: { version: 1, input: { conditions } },
		};

		expect( getSimpleForm( getFormDataFromRule( rule as EdgeRule ) ) ).toBe( expected );
	} );
} );
