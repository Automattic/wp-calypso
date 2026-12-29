import {
	buildRuleDefinition,
	CONTAINS_ANY_OP,
	STARTS_WITH_ANY_OP,
	canEditInWizard,
	createCondition,
	generateRuleName,
	getDefaultFormData,
	getErrorsAfterEdit,
	getFormDataFromRule,
	getFormFieldKey,
	getRequiredFieldErrors,
	getRuleFormErrors,
	getRuleOrderToSave,
	getWizardCatalogEntries,
} from '../rule-form';
import type { EdgeRule, EdgeRuleCatalogEntry } from '@automattic/api-core';

function wpError( message: string, data: unknown ) {
	return Object.assign( new Error( message ), {
		status: 400,
		statusCode: 400,
		error: 'invalid_field',
		data,
	} );
}

describe( 'getWizardCatalogEntries', () => {
	test( 'keeps one entry per wizard rule type, in wizard order', () => {
		const entry = ( rule_key: string ) => ( { rule_key } ) as EdgeRuleCatalogEntry;
		const catalog = [
			entry( 'managed.cache_bypass' ),
			entry( 'managed.security_fence' ),
			entry( 'managed.block_bad_asns' ),
			entry( 'managed.redirect' ),
			entry( 'managed.redirect' ),
		];

		expect( getWizardCatalogEntries( catalog ).map( ( e ) => e.rule_key ) ).toEqual( [
			'managed.security_fence',
			'managed.redirect',
			'managed.cache_bypass',
		] );
	} );
} );

describe( 'buildRuleDefinition', () => {
	test( 'builds a redirect with its settings and conditions', () => {
		const data = {
			...getDefaultFormData( 'managed.redirect' ),
			targetUrl: ' https://example.com/new ',
			statusCode: 302,
			preserveQuery: false,
			conditions: [
				createCondition( { field: 'http.path', op: 'eq', value: ' /old ' } ),
				createCondition( {
					field: 'http.header',
					op: 'exists',
					key: 'X-Test',
					negate: true,
					value: 'ignored',
				} ),
				createCondition( { field: 'geo.country', op: 'in', value: 'US, CA,\nMX' } ),
			],
		};

		expect( buildRuleDefinition( data, { version: 1 }, [ 'http.header' ] ) ).toEqual( {
			version: 1,
			input: {
				target_url: 'https://example.com/new',
				status_code: 302,
				preserve_query: false,
				conditions: [
					{ field: 'http.path', op: 'eq', value: '/old' },
					{ field: 'http.header', op: 'exists', key: 'X-Test', negate: true },
					{ field: 'geo.country', op: 'in', values: [ 'US', 'CA', 'MX' ] },
				],
			},
		} );
	} );

	test( 'sends only conditions for cache bypass', () => {
		const data = {
			...getDefaultFormData( 'managed.cache_bypass' ),
			targetUrl: 'leftover',
			conditions: [ createCondition( { value: '/cart' } ) ],
		};

		expect( buildRuleDefinition( data, { version: 1 } ).input ).toEqual( {
			conditions: [ { field: 'http.path', op: 'starts_with', value: '/cart' } ],
		} );
	} );

	test( 'splits query parameter names for ignore query args', () => {
		const data = {
			...getDefaultFormData( 'managed.cache_ignore_args' ),
			args: 'utm_source, gclid,',
			ignore: 'value',
			conditions: [ createCondition( { value: '/' } ) ],
		};

		expect( buildRuleDefinition( data, { version: 2 } ) ).toEqual( {
			version: 2,
			input: {
				args: [ 'utm_source', 'gclid' ],
				ignore: 'value',
				conditions: [ { field: 'http.path', op: 'starts_with', value: '/' } ],
			},
		} );
	} );
} );

describe( 'buildRuleDefinition for access rules', () => {
	test( 'builds an allowlist without conditions when none are given', () => {
		const data = {
			...getDefaultFormData( 'managed.ip_allowlist' ),
			ips: '203.0.113.10,\n198.51.100.0/24',
		};

		expect( data.conditions ).toEqual( [] );
		expect( buildRuleDefinition( data, { version: 1 } ) ).toEqual( {
			version: 1,
			input: { action: 'allow', ips: [ '203.0.113.10', '198.51.100.0/24' ] },
		} );
	} );

	test( 'builds an allowlist with conditions that narrow it', () => {
		const data = {
			...getDefaultFormData( 'managed.ip_allowlist' ),
			action: 'skip_challenge',
			ips: '203.0.113.10',
			conditions: [
				createCondition( { field: 'http.path', op: 'starts_with', value: '/wp-admin' } ),
			],
		};

		expect( buildRuleDefinition( data, { version: 1 } ).input ).toEqual( {
			action: 'skip_challenge',
			ips: [ '203.0.113.10' ],
			conditions: [ { field: 'http.path', op: 'starts_with', value: '/wp-admin' } ],
		} );
	} );

	test( 'builds a security fence, keeping the status code of a block rule', () => {
		const data = {
			...getDefaultFormData( 'managed.security_fence' ),
			blockStatusCode: 451,
			conditions: [ createCondition( { field: 'geo.country', op: 'in', value: 'CN, RU' } ) ],
		};

		expect( buildRuleDefinition( data, { version: 1 } ).input ).toEqual( {
			action: 'block',
			status_code: 451,
			conditions: [ { field: 'geo.country', op: 'in', values: [ 'CN', 'RU' ] } ],
		} );
		expect(
			buildRuleDefinition( { ...data, action: 'challenge' }, { version: 1 } ).input
		).not.toHaveProperty( 'status_code' );
	} );

	test.each( [ 'managed.block_ai_crawlers', 'managed.challenge_ai_crawlers' ] )(
		'sends no input for %s',
		( ruleKey ) => {
			const data = getDefaultFormData( ruleKey );

			expect( data.conditions ).toEqual( [] );
			expect( buildRuleDefinition( data, { version: 2 } ) ).toEqual( { version: 2, input: {} } );
			expect( getRequiredFieldErrors( data ).fields ).toEqual( {} );
		}
	);

	test( 'saves single IP addresses as ranges, which in_cidr requires', () => {
		const data = {
			...getDefaultFormData( 'managed.security_fence' ),
			conditions: [
				createCondition( {
					field: 'ip.src',
					op: 'in_cidr',
					value: '203.0.113.10, ::ffff:203.0.113.11, 2001:db8::1, 198.51.100.0/24',
				} ),
			],
		};

		expect( buildRuleDefinition( data, { version: 1 } ).input.conditions ).toEqual( [
			{
				field: 'ip.src',
				op: 'in_cidr',
				values: [ '203.0.113.10/32', '203.0.113.11/32', '2001:db8::1/128', '198.51.100.0/24' ],
			},
		] );
	} );
} );

describe( 'getFormDataFromRule', () => {
	test( 'reads an allowlist and a block rule’s status code back into the form', () => {
		const allowlist = getFormDataFromRule( {
			rule_key: 'managed.ip_allowlist',
			scope: 'site',
			rule_definition: {
				version: 1,
				input: { action: 'skip_challenge', ips: [ '203.0.113.10/32', '2001:db8::/48' ] },
			},
		} as unknown as EdgeRule );
		const fence = getFormDataFromRule( {
			rule_key: 'managed.security_fence',
			scope: 'site',
			rule_definition: {
				version: 1,
				input: {
					action: 'block',
					status_code: 451,
					conditions: [ { field: 'ip.src', op: 'in_cidr', values: [ '192.0.2.0/24' ] } ],
				},
			},
		} as unknown as EdgeRule );

		expect( allowlist ).toMatchObject( {
			action: 'skip_challenge',
			ips: '203.0.113.10/32, 2001:db8::/48',
			conditions: [],
		} );
		expect( fence ).toMatchObject( { action: 'block', blockStatusCode: 451 } );
	} );

	test( 'reads a rule back into the form, turning neq into a negated operator', () => {
		const rule = {
			rule_key: 'managed.redirect',
			scope: 'domain',
			domain_name: 'example.com',
			description: 'Old blog moved',
			rule_definition: {
				version: 1,
				input: {
					target_url: '/blog',
					status_code: 308,
					preserve_query: false,
					conditions: [
						{ field: 'http.path', op: 'neq', value: '/keep' },
						{ field: 'geo.country', op: 'in', values: [ 'US', 'CA' ] },
						{ field: 'geo.country', op: 'neq', value: 'PL' },
					],
				},
			},
		} as unknown as EdgeRule;

		const data = getFormDataFromRule( rule );

		expect( data ).toMatchObject( {
			ruleKey: 'managed.redirect',
			scope: 'domain',
			domainName: 'example.com',
			targetUrl: '/blog',
			statusCode: 308,
			preserveQuery: false,
			description: 'Old blog moved',
		} );
		expect( data.conditions ).toMatchObject( [
			{ field: 'http.path', op: 'eq', negate: true, value: '/keep' },
			{ field: 'geo.country', op: 'in', negate: false, value: 'US, CA' },
			{ field: 'geo.country', op: 'in', negate: true, value: 'PL' },
		] );
	} );
} );

describe( 'buildRuleDefinition with a key the matchers don’t list', () => {
	test( 'keeps the cookie name', () => {
		const data = {
			...getDefaultFormData( 'managed.cache_bypass' ),
			conditions: [
				createCondition( {
					field: 'http.cookie',
					op: 'exists',
					key: 'wordpress_logged_in',
				} ),
			],
		};

		expect( buildRuleDefinition( data, { version: 1 } ).input.conditions ).toEqual( [
			{ field: 'http.cookie', op: 'exists', key: 'wordpress_logged_in' },
		] );
	} );
} );

describe( '“starts with one of” and “contains one of” conditions', () => {
	const starts = ( value: string, negate = false ) => ( {
		field: 'http.path',
		op: 'starts_with',
		value,
		...( negate && { negate } ),
	} );

	test.each( [
		[
			'any of them',
			false,
			'/a, /b',
			{ logic: 'any', conditions: [ starts( '/a' ), starts( '/b' ) ] },
		],
		[
			'none of them',
			true,
			'/a, /b',
			{ logic: 'all', conditions: [ starts( '/a', true ), starts( '/b', true ) ] },
		],
	] )( 'saves %s as a group, and reads it back', ( _, negate, value, group ) => {
		const row = { field: 'http.path', op: STARTS_WITH_ANY_OP, negate, value };
		const data = {
			...getDefaultFormData( 'managed.security_fence' ),
			conditions: [ createCondition( row ) ],
		};

		const definition = buildRuleDefinition( data, { version: 1 } );
		expect( definition.input.conditions ).toEqual( [ group ] );

		const rule = {
			rule_key: 'managed.security_fence',
			scope: 'site',
			rule_definition: definition,
		} as unknown as EdgeRule;
		expect( canEditInWizard( rule ) ).toBe( true );
		expect( getFormDataFromRule( rule ).conditions ).toMatchObject( [ row ] );
	} );

	test.each( [
		[ 'any', false ],
		[ 'all', true ],
	] )( 'saves several user agents as an “%s” group, and reads it back', ( logic, negate ) => {
		const row = {
			field: 'http.user_agent',
			op: CONTAINS_ANY_OP,
			negate,
			value: 'AhrefsBot, SemrushBot',
		};
		const definition = buildRuleDefinition(
			{
				...getDefaultFormData( 'managed.security_fence' ),
				conditions: [ createCondition( row ) ],
			},
			{ version: 1 }
		);
		const contains = { field: 'http.user_agent', op: 'contains', ...( negate && { negate } ) };
		expect( definition.input.conditions ).toEqual( [
			{
				logic,
				conditions: [
					{ ...contains, value: 'AhrefsBot' },
					{ ...contains, value: 'SemrushBot' },
				],
			},
		] );

		const rule = {
			rule_key: 'managed.security_fence',
			scope: 'site',
			rule_definition: definition,
		} as unknown as EdgeRule;
		expect( canEditInWizard( rule ) ).toBe( true );
		expect( getFormDataFromRule( rule ).conditions ).toMatchObject( [ row ] );
	} );

	test( 'takes no more than 20 values', () => {
		const getErrors = ( length: number ) =>
			getRequiredFieldErrors( {
				...getDefaultFormData( 'managed.security_fence' ),
				conditions: [
					createCondition( {
						field: 'http.user_agent',
						op: CONTAINS_ANY_OP,
						value: Array.from( { length }, ( _, i ) => `Bot${ i }` ).join( ', ' ),
					} ),
				],
			} ).fields;

		expect( getErrors( 20 ) ).toEqual( {} );
		expect( getErrors( 21 ) ).toEqual( { 'conditions.0.value': 'Enter at most 20 values.' } );
	} );

	test( 'saves a single value without a group', () => {
		const data = {
			...getDefaultFormData( 'managed.security_fence' ),
			conditions: [ createCondition( { op: STARTS_WITH_ANY_OP, value: '/a' } ) ],
		};

		expect( buildRuleDefinition( data, { version: 1 } ).input.conditions ).toEqual( [
			starts( '/a' ),
		] );
	} );
} );

describe( 'canEditInWizard', () => {
	const rule = ( rule_key: string, input: Record< string, unknown > ) => ( {
		rule_key,
		rule_definition: { version: 1, input },
	} );
	const conditions = [ { field: 'http.path', op: 'eq', value: '/a' } ];

	test.each( [
		[ 'a redirect with all-matching conditions', rule( 'managed.redirect', { conditions } ), true ],
		[
			'a rule with condition_logic all',
			rule( 'managed.cache_bypass', { conditions, condition_logic: 'all' } ),
			true,
		],
		[
			'a rule with any-matching conditions',
			rule( 'managed.cache_bypass', { conditions, condition_logic: 'any' } ),
			false,
		],
		[
			'a rule with a condition group',
			rule( 'managed.cache_bypass', {
				conditions: [ { logic: 'any', conditions } ],
			} ),
			false,
		],
		[
			'a security fence with a group of different conditions',
			rule( 'managed.security_fence', {
				action: 'block',
				conditions: [
					{
						logic: 'any',
						conditions: [
							{ field: 'http.path', op: 'starts_with', value: '/a' },
							{ field: 'http.user_agent', op: 'starts_with', value: 'b' },
						],
					},
				],
			} ),
			false,
		],
		[
			'a security fence with a group value the comma-separated list would split',
			rule( 'managed.security_fence', {
				action: 'block',
				conditions: [
					{
						logic: 'any',
						conditions: [ { field: 'http.path', op: 'starts_with', value: '/a,b' } ],
					},
				],
			} ),
			false,
		],
		[
			'a security fence with all-matching conditions',
			rule( 'managed.security_fence', { action: 'block', conditions } ),
			true,
		],
		[
			'a list with a value that has a comma',
			rule( 'managed.cache_bypass', {
				conditions: [ { field: 'http.user_agent', op: 'in', values: [ 'Bot (a, b)' ] } ],
			} ),
			false,
		],
		[ 'an AI crawler block', rule( 'managed.block_ai_crawlers', {} ), true ],
		[ 'a type the wizard doesn’t offer', rule( 'managed.block_bad_asns', {} ), false ],
	] )( '%s → %s', ( _, value, expected ) => {
		expect( canEditInWizard( value ) ).toBe( expected );
	} );
} );

describe( 'generateRuleName', () => {
	test( 'names the rule after its type and the time', () => {
		const name = generateRuleName( 'managed.cache_ignore_args', 1_700_000_000_000 );

		expect( name ).toBe( `cache-ignore-args-${ ( 1_700_000_000_000 ).toString( 36 ) }` );
		expect( name ).toMatch( /^[a-z0-9][a-z0-9_-]{0,190}$/ );
	} );
} );

describe( 'getFormFieldKey', () => {
	test.each( [
		[ 'rule_definition.input.target_url', 'target_url' ],
		[ 'input.args', 'args' ],
		[ 'input.conditions[1].value', 'conditions.1.value' ],
		[ 'input.conditions[0].values', 'conditions.0.value' ],
		[ 'input.conditions[0].values[2]', 'conditions.0.value' ],
		[ 'input.args[3]', 'args' ],
		[ 'input.ips[1]', 'ips' ],
		[ 'input.action', 'action' ],
		[ 'input.conditions[2]', 'conditions.2' ],
		[ 'input.conditions[1].conditions[0].value', 'conditions.1.value' ],
		[ 'input.conditions[1].conditions', 'conditions.1' ],
		[ 'input.conditions', 'conditions' ],
		[ 'domain_name', 'domain_name' ],
		[ 'scope', 'domain_name' ],
		[ 'rule_key', null ],
		[ 'rule_definition.version', null ],
	] )( '%s → %s', ( path, key ) => {
		expect( getFormFieldKey( path ) ).toBe( key );
	} );
} );

describe( 'getRuleFormErrors', () => {
	test( 'puts each entry of data.errors next to its field', () => {
		const error = wpError( 'Validation failed.', {
			status: 400,
			errors: [
				{ field: 'input.target_url', message: 'target_url must be a URL.' },
				{ field: 'input.conditions[0].value', message: 'Too long.' },
				{ field: 'rule_definition.version', message: 'Unsupported version.' },
			],
		} );

		expect( getRuleFormErrors( error ) ).toEqual( {
			fields: { target_url: 'target_url must be a URL.', 'conditions.0.value': 'Too long.' },
			general: [ 'Unsupported version.' ],
		} );
	} );

	test( 'uses data.field with the error message', () => {
		const error = wpError( 'Condition groups are not supported for this rule.', {
			field: 'input.conditions[1]',
		} );

		expect( getRuleFormErrors( error ) ).toEqual( {
			fields: { 'conditions.1': 'Condition groups are not supported for this rule.' },
			general: [],
		} );
	} );

	test( 'shows an error without a field, such as a full quota, on its own', () => {
		const error = wpError( 'This site has reached its limit of 20 rules.', { status: 409 } );

		expect( getRuleFormErrors( error ) ).toEqual( {
			fields: {},
			general: [ 'This site has reached its limit of 20 rules.' ],
		} );
	} );
} );

describe( 'getRequiredFieldErrors', () => {
	test( 'asks for missing values, names and settings', () => {
		const data = {
			...getDefaultFormData( 'managed.redirect' ),
			scope: 'domain' as const,
			conditions: [
				createCondition( { field: 'http.cookie', op: 'eq', key: ' ', value: '' } ),
				createCondition( { field: 'http.referer', op: 'exists' } ),
			],
		};

		expect( getRequiredFieldErrors( data, [ 'http.cookie' ] ).fields ).toEqual( {
			'conditions.0.key': 'Enter a name.',
			'conditions.0.value': 'Enter a value.',
			target_url: 'Enter the URL or path to redirect to.',
			domain_name: 'Choose a domain.',
		} );
	} );

	test( 'refuses values in lists that can’t be right', () => {
		const data = {
			...getDefaultFormData( 'managed.security_fence' ),
			conditions: [
				createCondition( { field: 'ip.src', op: 'in', value: '203.0.113.10, 203.0.113.0/24' } ),
				createCondition( {
					field: 'ip.src',
					op: 'in_cidr',
					value: '203.0.113.10, 203.0.113.0/24',
				} ),
				createCondition( { field: 'geo.country', op: 'in', value: 'pl, XK, T1' } ),
				createCondition( { field: 'geo.country', op: 'in', value: 'PL, Narnia' } ),
				createCondition( { field: 'geo.asn', op: 'in', value: 'AS64496' } ),
				createCondition( { field: 'http.path', op: 'in', value: '/a, b' } ),
				createCondition( { field: 'http.user_agent', op: 'in', value: 'curl, wget' } ),
			],
		};

		expect( Object.keys( getRequiredFieldErrors( data ).fields ) ).toEqual( [
			'conditions.0.value',
			'conditions.3.value',
			'conditions.4.value',
			'conditions.5.value',
		] );
	} );

	test( 'asks for query parameters on ignore query args', () => {
		const data = {
			...getDefaultFormData( 'managed.cache_ignore_args' ),
			args: ' , ',
			conditions: [ createCondition( { value: '/' } ) ],
		};

		expect( getRequiredFieldErrors( data ).fields ).toEqual( {
			args: 'Enter at least one query parameter.',
		} );
	} );

	test( 'asks for IP addresses on an allowlist, and no more than 100', () => {
		const data = getDefaultFormData( 'managed.ip_allowlist' );
		const tooMany = Array.from( { length: 101 }, ( _, i ) => `198.51.100.${ i }` ).join( ',' );

		expect( getRequiredFieldErrors( data ).fields ).toEqual( {
			ips: 'Enter at least one IP address.',
		} );
		expect( getRequiredFieldErrors( { ...data, ips: tooMany } ).fields ).toEqual( {
			ips: 'Enter at most 100 IP addresses.',
		} );
	} );

	test( 'asks for a condition on a security fence', () => {
		const data = { ...getDefaultFormData( 'managed.security_fence' ), conditions: [] };

		expect( getRequiredFieldErrors( data ).fields ).toEqual( {
			conditions: 'Add at least one condition.',
		} );
	} );
} );

describe( 'getRuleOrderToSave', () => {
	test.each( [
		[ 'managed.security_fence', 100 ],
		[ 'managed.block_ai_crawlers', 100 ],
		[ 'managed.challenge_ai_crawlers', 100 ],
		[ 'managed.ip_allowlist', undefined ],
		[ 'managed.redirect', undefined ],
		[ 'managed.cache_bypass', undefined ],
		[ 'managed.cache_ignore_args', undefined ],
	] )( 'saves a new or default-order %s rule with %s', ( ruleKey, expected ) => {
		expect( getRuleOrderToSave( ruleKey ) ).toBe( expected );
		expect( getRuleOrderToSave( ruleKey, 0 ) ).toBe( expected );
	} );

	test( 'keeps an order that was set on purpose', () => {
		expect( getRuleOrderToSave( 'managed.security_fence', 50 ) ).toBeUndefined();
	} );
} );

describe( 'rewrite and header rules', () => {
	const conditions = [ { field: 'http.path', op: 'starts_with', value: '/' } ];
	const getRule = ( rule_key: string, input: Record< string, unknown > ) =>
		( {
			rule_key,
			scope: 'site',
			rule_definition: { version: 1, input: { conditions, ...input } },
		} ) as unknown as EdgeRule;

	test.each( [
		[ 'managed.rewrite', { path: '/new' } ],
		[ 'managed.rewrite', { query: 'lang=en&page=2' } ],
		[ 'managed.rewrite', { path: '/new', query: 'lang=en' } ],
		[
			'managed.request_header',
			{ operation: 'set', header: 'X-Country', value: '{{geo.country}}' },
		],
		[ 'managed.request_header', { operation: 'remove', header: [ 'X-A', 'X-B' ] } ],
		[ 'managed.response_header', { operation: 'set', header: 'Link', value: '</a>, </b>' } ],
		[ 'managed.response_header', { operation: 'remove', header: 'X-Powered-By' } ],
	] )( 'opens and saves a %s rule without changes: %j', ( ruleKey, input ) => {
		const rule = getRule( ruleKey, input );

		expect( canEditInWizard( rule ) ).toBe( true );
		const data = getFormDataFromRule( rule );
		expect( getRequiredFieldErrors( data ).fields ).toEqual( {} );
		expect( buildRuleDefinition( data, { version: 1 } ) ).toEqual( rule.rule_definition );
	} );

	test.each( [
		[ 'an empty query string', 'managed.rewrite', { path: '/new', query: '' } ],
		[ 'an empty value', 'managed.response_header', { operation: 'set', header: 'X-A', value: '' } ],
		[ 'outer spaces', 'managed.response_header', { operation: 'set', header: 'X-A', value: ' a' } ],
		[ 'an unknown operation', 'managed.request_header', { operation: 'append', header: 'X-A' } ],
		[ 'an unknown setting', 'managed.rewrite', { path: '/new', keep: true } ],
		[
			'a header it blocks',
			'managed.request_header',
			{ operation: 'set', header: 'Host', value: 'a' },
		],
	] )( 'doesn’t edit a rule with %s', ( _, ruleKey, input ) => {
		expect( canEditInWizard( getRule( ruleKey, input ) ) ).toBe( false );
	} );

	const request = { ruleKey: 'managed.request_header', header: 'X-A', value: 'a' };
	const response = { ruleKey: 'managed.response_header', header: 'X-A', value: 'a' };
	const manyHeaders = Array.from( { length: 33 }, ( _, i ) => `X-${ i }` ).join( ', ' );

	test.each( [
		[ [ 'path' ], { ruleKey: 'managed.rewrite' } ],
		[ [ 'path' ], { ruleKey: 'managed.rewrite', path: 'https://example.com/new' } ],
		[ [ 'path' ], { ruleKey: 'managed.rewrite', path: '/new?lang=en' } ],
		[ [ 'query' ], { ruleKey: 'managed.rewrite', query: '?lang=en' } ],
		[ [ 'header', 'value' ], { ...request, header: '', value: '' } ],
		[ [ 'header' ], { ...request, header: 'X-A, X-B' } ],
		[ [ 'header' ], { ...request, header: 'authorization' } ],
		[ [ 'header' ], { ...response, header: 'Set-Cookie' } ],
		[ [ 'header' ], { ...request, operation: 'remove', header: '' } ],
		[ [ 'header' ], { ...request, operation: 'remove', header: manyHeaders } ],
		[ [ 'header' ], { ...request, operation: 'remove', header: 'X-A, X-Real-IP' } ],
		[ [ 'header' ], { ...response, operation: 'remove', header: 'content-type' } ],
		[ [ 'value' ], { ...request, value: 'v={{geo.country}}' } ],
		[ [ 'value' ], { ...request, value: '{{geo.country}}{{geo.asn}}' } ],
		[ [ 'value' ], { ...response, value: '{{geo.country}}' } ],
		[ [], { ...response, value: '\\{\\{geo.country}}' } ],
		[ [], { ...response, operation: 'remove', header: 'Set-Cookie, Content-Security-Policy' } ],
	] )( 'finds errors in %j for %j', ( fields, edits ) => {
		const data = {
			...getDefaultFormData( edits.ruleKey ),
			conditions: [ createCondition( { value: '/' } ) ],
			...edits,
		};

		expect( Object.keys( getRequiredFieldErrors( data ).fields ) ).toEqual( fields );
	} );

	test( 'shows a server error on the header list, until the operation changes', () => {
		const errors = getRuleFormErrors(
			wpError( 'No.', { field: 'rule_definition.input.header[1]' } )
		);
		const data = getDefaultFormData( 'managed.request_header' );

		expect( errors.fields ).toEqual( { header: 'No.' } );
		expect( getErrorsAfterEdit( errors, data, { value: 'a' } ).fields ).toEqual( errors.fields );
		expect( getErrorsAfterEdit( errors, data, { operation: 'remove' } ).fields ).toEqual( {} );
	} );
} );
