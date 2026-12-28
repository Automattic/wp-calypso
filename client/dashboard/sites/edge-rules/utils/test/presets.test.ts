import { getAvailablePresets } from '../presets';
import { WIZARD_RULE_KEYS, buildRuleDefinition } from '../rule-form';
import type { RulePresetId } from '../presets';

const entries = ( ruleKeys: string[] ) => ruleKeys.map( ( rule_key ) => ( { rule_key } ) );

describe( 'getAvailablePresets', () => {
	const presets = getAvailablePresets( entries( WIZARD_RULE_KEYS ) );

	test.each< [ RulePresetId, string, Record< string, unknown > ] >( [
		[
			'admin_ip_lock',
			'managed.security_fence',
			{
				action: 'block',
				conditions: [
					{ field: 'ip.src', op: 'in_cidr', values: [ '203.0.113.10/32' ], negate: true },
					{
						logic: 'any',
						conditions: [
							{ field: 'http.path', op: 'starts_with', value: '/wp-admin/' },
							{ field: 'http.path', op: 'starts_with', value: '/wp-login.php' },
						],
					},
					{ field: 'http.path', op: 'eq', value: '/wp-admin/admin-ajax.php', negate: true },
				],
			},
		],
		[
			'block_bot',
			'managed.security_fence',
			{
				action: 'block',
				conditions: [ { field: 'http.user_agent', op: 'contains', value: '' } ],
			},
		],
		[
			'block_ips',
			'managed.security_fence',
			{ action: 'block', conditions: [ { field: 'ip.src', op: 'in_cidr', values: [] } ] },
		],
		[ 'trusted_ips', 'managed.ip_allowlist', { action: 'allow', ips: [] } ],
		[
			'countries',
			'managed.security_fence',
			{ action: 'block', conditions: [ { field: 'geo.country', op: 'in', values: [] } ] },
		],
		[
			'redirect_old_url',
			'managed.redirect',
			{
				conditions: [ { field: 'http.path', op: 'eq', value: '' } ],
				target_url: '',
				status_code: 301,
				preserve_query: true,
			},
		],
		[
			'never_cache',
			'managed.cache_bypass',
			{ conditions: [ { field: 'http.path', op: 'eq', value: '' } ] },
		],
		[
			'ignore_tracking_args',
			'managed.cache_ignore_args',
			{
				conditions: [ { field: 'http.path', op: 'starts_with', value: '/' } ],
				args: [
					'utm_source',
					'utm_medium',
					'utm_campaign',
					'utm_term',
					'utm_content',
					'utm_id',
					'gclid',
					'gbraid',
					'wbraid',
					'fbclid',
					'msclkid',
					'ttclid',
					'mc_cid',
					'mc_eid',
				],
				ignore: 'arg',
			},
		],
		[ 'keep_ai_crawlers_off', 'managed.block_ai_crawlers', {} ],
	] )( '%s pre-fills %s', ( id, ruleKey, input ) => {
		const data = presets.find( ( preset ) => preset.id === id )?.getFormData( '203.0.113.10' );

		expect( data?.ruleKey ).toBe( ruleKey );
		expect( data && buildRuleDefinition( data, { version: 1 } ).input ).toEqual( input );
	} );

	test( 'leaves out presets whose rule type isn’t in the catalog', () => {
		const available = getAvailablePresets(
			entries( [ 'managed.redirect', 'managed.block_ai_crawlers' ] )
		);

		expect( available.map( ( preset ) => preset.id ) ).toEqual( [
			'keep_ai_crawlers_off',
			'redirect_old_url',
		] );
		expect( available[ 0 ].ruleKeyOptions ).toEqual( [ 'managed.block_ai_crawlers' ] );
	} );
} );
