import { __ } from '@wordpress/i18n';
import {
	CONTAINS_ANY_OP,
	STARTS_WITH_ANY_OP,
	createCondition,
	getDefaultFormData,
} from './rule-form';
import type { RuleFormData } from './rule-form';
import type { EdgeRuleCatalogEntry } from '@automattic/api-core';

/**
 * Matched exactly, so each name is listed: the API takes no wildcards here.
 */
const TRACKING_PARAMETERS = [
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
];

export type RulePresetId =
	| 'block_bot'
	| 'countries'
	| 'keep_ai_crawlers_off'
	| 'redirect_old_url'
	| 'block_ips'
	| 'trusted_ips'
	| 'never_cache'
	| 'admin_ip_lock'
	| 'ignore_tracking_args';

export interface RulePreset {
	/**
	 * Stable: identifies the preset in analytics.
	 */
	id: RulePresetId;
	ruleKey: string;
	/**
	 * Rule types step 2 lets the visitor switch between, `ruleKey` included.
	 */
	ruleKeyOptions?: string[];
	title: string;
	description: string;
	getFormData: ( visitorIp?: string ) => RuleFormData;
}

/**
 * Ordered roughly by how often customers ask support for each one.
 */
function getPresets(): RulePreset[] {
	return [
		{
			id: 'block_bot',
			ruleKey: 'managed.security_fence',
			title: __( 'Block a bot or scraper' ),
			description: __(
				'Turn away requests by their user agent. Enter names that only the bots use, such as AhrefsBot or SemrushBot.'
			),
			getFormData: () => ( {
				...getDefaultFormData( 'managed.security_fence' ),
				conditions: [ createCondition( { field: 'http.user_agent', op: CONTAINS_ANY_OP } ) ],
			} ),
		},
		{
			id: 'countries',
			ruleKey: 'managed.security_fence',
			title: __( 'Block or challenge visitors from countries' ),
			description: __( 'Turn them away, or make them pass a browser check first.' ),
			getFormData: () => ( {
				...getDefaultFormData( 'managed.security_fence' ),
				conditions: [ createCondition( { field: 'geo.country', op: 'in' } ) ],
			} ),
		},
		{
			id: 'keep_ai_crawlers_off',
			ruleKey: 'managed.block_ai_crawlers',
			ruleKeyOptions: [ 'managed.block_ai_crawlers', 'managed.challenge_ai_crawlers' ],
			title: __( 'Keep AI crawlers off my site' ),
			description: __( 'Block known AI crawlers, or make them pass a browser check first.' ),
			getFormData: () => getDefaultFormData( 'managed.block_ai_crawlers' ),
		},
		{
			id: 'redirect_old_url',
			ruleKey: 'managed.redirect',
			title: __( 'Redirect an old URL' ),
			description: __( 'Send visitors from a page that moved to its new address.' ),
			getFormData: () => ( {
				...getDefaultFormData( 'managed.redirect' ),
				conditions: [ createCondition( { field: 'http.path', op: 'eq' } ) ],
			} ),
		},
		{
			id: 'block_ips',
			ruleKey: 'managed.security_fence',
			title: __( 'Block IP addresses' ),
			description: __( 'Turn away requests from addresses or ranges you choose.' ),
			getFormData: () => ( {
				...getDefaultFormData( 'managed.security_fence' ),
				conditions: [ createCondition( { field: 'ip.src', op: 'in_cidr' } ) ],
			} ),
		},
		{
			id: 'trusted_ips',
			ruleKey: 'managed.ip_allowlist',
			title: __( 'Let trusted IP addresses skip my security rules' ),
			description: __(
				'Keep your security rules from stopping your office, monitoring or other services you trust.'
			),
			getFormData: () => getDefaultFormData( 'managed.ip_allowlist' ),
		},
		{
			id: 'never_cache',
			ruleKey: 'managed.cache_bypass',
			title: __( 'Never cache a page' ),
			description: __(
				'Always serve one page fresh from your site. Enter its exact path, such as /my-account/, with the slash at the end.'
			),
			getFormData: () => ( {
				...getDefaultFormData( 'managed.cache_bypass' ),
				conditions: [ createCondition( { field: 'http.path', op: 'eq' } ) ],
			} ),
		},
		{
			id: 'admin_ip_lock',
			ruleKey: 'managed.security_fence',
			title: __( 'Only let my IP addresses into WordPress admin' ),
			description: __(
				'Block everyone else from wp-admin and wp-login.php, except admin-ajax.php, which plugins use on your public pages. Your visitors can’t log in or open password-protected posts, and you’re blocked too if your IP address changes.'
			),
			getFormData: ( visitorIp = '' ) => ( {
				...getDefaultFormData( 'managed.security_fence' ),
				action: 'block',
				conditions: [
					createCondition( { field: 'ip.src', op: 'in_cidr', negate: true, value: visitorIp } ),
					createCondition( {
						field: 'http.path',
						op: STARTS_WITH_ANY_OP,
						value: '/wp-admin/, /wp-login.php',
					} ),
					// Plugins call it from the public site, for visitors who aren’t logged in.
					createCondition( {
						field: 'http.path',
						op: 'eq',
						negate: true,
						value: '/wp-admin/admin-ajax.php',
					} ),
				],
			} ),
		},
		{
			id: 'ignore_tracking_args',
			ruleKey: 'managed.cache_ignore_args',
			title: __( 'Cache links from ads and newsletters' ),
			description: __(
				'Serve one cached copy of a page, whatever tracking parameters its link has. Visits served from the cache don’t reach PHP, so tracking on your server misses them. Tracking in the browser, such as Google Analytics and WooCommerce order attribution, still works.'
			),
			getFormData: () => ( {
				...getDefaultFormData( 'managed.cache_ignore_args' ),
				args: TRACKING_PARAMETERS.join( ', ' ),
				ignore: 'arg',
				conditions: [ createCondition( { field: 'http.path', op: 'starts_with', value: '/' } ) ],
			} ),
		},
	];
}

/**
 * The wizard's starting points, without those whose rule type isn't in the catalog.
 */
export function getAvailablePresets(
	entries: Pick< EdgeRuleCatalogEntry, 'rule_key' >[]
): RulePreset[] {
	const isAvailable = ( ruleKey: string ) =>
		entries.some( ( entry ) => entry.rule_key === ruleKey );
	return getPresets()
		.filter( ( preset ) => isAvailable( preset.ruleKey ) )
		.map( ( preset ) => ( {
			...preset,
			ruleKeyOptions: preset.ruleKeyOptions?.filter( isAvailable ),
		} ) );
}
