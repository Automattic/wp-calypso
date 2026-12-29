import { describeRule, getRuleTypeLabel } from '../describe-rule';

const describe_ = ( rule_key: string, input: Record< string, unknown > ) =>
	describeRule( { rule_key, rule_name: 'my-rule', rule_definition: { version: 1, input } }, 'en' );

describe( 'describeRule', () => {
	test( 'describes a cache bypass', () => {
		expect(
			describe_( 'managed.cache_bypass', {
				conditions: [ { field: 'http.path', op: 'eq', value: '/wp-login.php' } ],
			} )
		).toBe( 'Skip the edge cache where the path is /wp-login.php' );
	} );

	test( 'describes a redirect with its target', () => {
		expect(
			describe_( 'managed.redirect', {
				target_url: '/new',
				conditions: [ { field: 'http.path', op: 'starts_with', value: '/old' } ],
			} )
		).toBe( 'Redirect requests where the path starts with /old to /new' );
	} );

	test( 'describes a security fence that challenges countries', () => {
		expect(
			describe_( 'managed.security_fence', {
				action: 'challenge',
				conditions: [ { field: 'geo.country', op: 'in', values: [ 'CN', 'RU' ] } ],
			} )
		).toBe( 'Challenge requests where the country is China or Russia' );
	} );

	test( 'joins conditions with "or" when any of them may match, and groups nested ones', () => {
		expect(
			describe_( 'managed.security_fence', {
				action: 'block',
				condition_logic: 'any',
				conditions: [
					{ field: 'http.user_agent', op: 'contains', value: 'BadBot' },
					{
						logic: 'all',
						conditions: [
							{ field: 'http.path', op: 'starts_with', value: '/wp-admin' },
							{ field: 'ip.src', op: 'in_cidr', values: [ '203.0.113.0/24' ], negate: true },
						],
					},
				],
			} )
		).toBe(
			'Block requests where the user agent contains BadBot or (the path starts with /wp-admin and the IP address is not in 203.0.113.0/24)'
		);
	} );

	test( 'describes a group of starts_with conditions as one condition', () => {
		expect(
			describe_( 'managed.security_fence', {
				action: 'block',
				conditions: [
					{
						logic: 'any',
						conditions: [
							{ field: 'http.path', op: 'starts_with', value: '/wp-admin' },
							{ field: 'http.path', op: 'starts_with', value: '/wp-login.php' },
						],
					},
				],
			} )
		).toBe( 'Block requests where the path starts with /wp-admin or /wp-login.php' );
	} );

	test( 'describes keyed fields and the exists operator', () => {
		expect(
			describe_( 'managed.cache_bypass', {
				conditions: [
					{ field: 'http.cookie', op: 'exists', key: 'wp_session' },
					{ field: 'http.referer', op: 'exists', negate: true },
				],
			} )
		).toBe(
			'Skip the edge cache where the wp_session cookie is present and the referrer is missing'
		);
	} );

	test( 'shortens long value lists', () => {
		expect(
			describe_( 'managed.ip_allowlist', {
				action: 'skip_challenge',
				ips: [ '1.1.1.1', '2.2.2.2', '3.3.3.3', '4.4.4.4', '5.5.5.5', '6.6.6.6' ],
			} )
		).toBe( 'Let 1.1.1.1, 2.2.2.2, 3.3.3.3, 4.4.4.4, and 2 more skip your challenge rules' );
	} );

	test.each( [
		[ { path: '/new' }, 'Serve /new where the path is /old' ],
		[ { path: '/new', query: 'lang=en' }, 'Serve /new?lang=en where the path is /old' ],
		[ { query: 'lang=en' }, 'Change the query string to lang=en where the path is /old' ],
	] )( 'describes a rewrite to %j', ( input, sentence ) => {
		const conditions = [ { field: 'http.path', op: 'eq', value: '/old' } ];
		expect( describe_( 'managed.rewrite', { ...input, conditions } ) ).toBe( sentence );
	} );

	test( 'describes headers, ignored query parameters and crawler rules', () => {
		expect(
			describe_( 'managed.response_header', {
				operation: 'set',
				header: 'X-Frame-Options',
				value: 'DENY',
				conditions: [ { field: 'http.path', op: 'starts_with', value: '/' } ],
			} )
		).toBe( 'Set the X-Frame-Options response header to DENY where the path starts with /' );
		expect(
			describe_( 'managed.request_header', {
				operation: 'remove',
				header: [ 'X-A', 'X-B' ],
				conditions: [ { field: 'http.method', op: 'eq', value: 'POST' } ],
			} )
		).toBe( 'Remove the X-A and X-B request headers where the request method is POST' );
		expect(
			describe_( 'managed.cache_ignore_args', {
				args: [ 'utm_source', 'gclid' ],
				ignore: 'arg',
				conditions: [ { field: 'http.path', op: 'starts_with', value: '/' } ],
			} )
		).toBe( 'Ignore utm_source and gclid in the edge cache where the path starts with /' );
		expect( describe_( 'managed.block_ai_crawlers', {} ) ).toBe( 'Block AI crawlers' );
	} );

	test( 'says "none of" for a negated list and "or N more" for a long list of alternatives', () => {
		expect(
			describe_( 'managed.security_fence', {
				action: 'block',
				conditions: [ { field: 'geo.country', op: 'in', values: [ 'CN', 'RU' ], negate: true } ],
			} )
		).toBe( 'Block requests where the country is none of China and Russia' );
		expect(
			describe_( 'managed.security_fence', {
				action: 'block',
				conditions: [
					{ field: 'geo.country', op: 'in', values: [ 'A', 'B', 'C', 'D', 'E', 'F' ] },
				],
			} )
		).toBe( 'Block requests where the country is A, B, C, D, or 2 more' );
	} );

	test( 'falls back to the rule name for unknown rule types', () => {
		expect( describe_( 'managed.something_new', {} ) ).toBe( 'my-rule' );
		expect( getRuleTypeLabel( 'managed.something_new' ) ).toBe( 'managed.something_new' );
	} );
} );
