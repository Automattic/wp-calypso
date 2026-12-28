import { __, _n, sprintf } from '@wordpress/i18n';
import { getIntlLocale } from '../../../utils/locale';
import { isRecord, readStartsWithGroup } from './condition-groups';
import { getCountryName } from './countries';
import type { EdgeRule } from '@automattic/api-core';

interface Condition {
	field?: string;
	op?: string;
	value?: unknown;
	values?: unknown[];
	key?: string;
	negate?: boolean;
	logic?: string;
	conditions?: Condition[];
}

const MAX_LISTED_VALUES = 5;

function asStrings( value: unknown ): string[] {
	if ( Array.isArray( value ) ) {
		return value.map( String );
	}
	return value === undefined || value === null || value === '' ? [] : [ String( value ) ];
}

function formatList( items: string[], locale: string, type: 'conjunction' | 'disjunction' ) {
	let listed = items;
	if ( items.length > MAX_LISTED_VALUES ) {
		const more = items.length - ( MAX_LISTED_VALUES - 1 );
		listed = [
			...items.slice( 0, MAX_LISTED_VALUES - 1 ),
			/* translators: %d: number of values not listed */
			sprintf( _n( '%d more', '%d more', more ), more ),
		];
	}
	return new Intl.ListFormat( getIntlLocale( locale ), { style: 'long', type } ).format( listed );
}

function describeField( field: string, key?: string ): string {
	switch ( field ) {
		case 'ip.src':
			return __( 'the IP address' );
		case 'geo.country':
			return __( 'the country' );
		case 'geo.asn':
			return __( 'the network (ASN)' );
		case 'tls.ja3':
			return __( 'the JA3 fingerprint' );
		case 'tls.ja4_stable':
			return __( 'the JA4 fingerprint' );
		case 'http.method':
			return __( 'the request method' );
		case 'http.host':
			return __( 'the host' );
		case 'http.path':
			return __( 'the path' );
		case 'http.query':
			return __( 'the query string' );
		case 'http.uri':
			return __( 'the URL' );
		case 'http.user_agent':
			return __( 'the user agent' );
		case 'http.referer':
			return __( 'the referrer' );
		case 'http.header':
			/* translators: %s: HTTP header name, e.g. X-Forwarded-For */
			return sprintf( __( 'the %s header' ), key ?? '' );
		case 'http.cookie':
			/* translators: %s: cookie name */
			return sprintf( __( 'the %s cookie' ), key ?? '' );
		case 'http.query.param':
			/* translators: %s: query parameter name, e.g. utm_source */
			return sprintf( __( 'the %s query parameter' ), key ?? '' );
		case 'http.path.extension':
			return __( 'the file extension' );
		default:
			return field;
	}
}

function describeCondition( condition: Condition, locale: string ): string {
	if ( Array.isArray( condition.conditions ) ) {
		const startsWith = readStartsWithGroup( condition );
		if ( startsWith ) {
			return describeCondition( { ...startsWith, op: 'starts_with' }, locale );
		}
		return describeConditions( condition.conditions, condition.logic, locale, true );
	}

	const field = describeField( condition.field ?? '', condition.key );
	let values = asStrings( condition.values ?? condition.value );
	if ( condition.field === 'geo.country' ) {
		values = values.map( ( code ) => getCountryName( code, getIntlLocale( locale ) ) ?? code );
	}
	const negate = !! condition.negate;
	const anyOf = formatList( values, locale, 'disjunction' );
	const isNot = () =>
		values.length > 1
			? sprintf(
					/* translators: %1$s: request field, e.g. "the country", %2$s: list of values */
					__( '%1$s is none of %2$s' ),
					field,
					formatList( values, locale, 'conjunction' )
				)
			: sprintf(
					/* translators: %1$s: request field, e.g. "the path", %2$s: a value */
					__( '%1$s is not %2$s' ),
					field,
					anyOf
				);

	switch ( condition.op ) {
		case 'eq':
		case 'in':
		case 'neq': {
			const isEqual = ( condition.op === 'neq' ) === negate;
			return isEqual
				? /* translators: %1$s: request field, e.g. "the path", %2$s: one or more values */
					sprintf( __( '%1$s is %2$s' ), field, anyOf )
				: isNot();
		}
		case 'in_cidr':
			return negate
				? /* translators: %1$s: request field, e.g. "the IP address", %2$s: one or more IP ranges */
					sprintf( __( '%1$s is not in %2$s' ), field, anyOf )
				: /* translators: %1$s: request field, e.g. "the IP address", %2$s: one or more IP ranges */
					sprintf( __( '%1$s is in %2$s' ), field, anyOf );
		case 'contains':
			return negate
				? /* translators: %1$s: request field, e.g. "the path", %2$s: text */
					sprintf( __( '%1$s doesn’t contain %2$s' ), field, anyOf )
				: /* translators: %1$s: request field, e.g. "the path", %2$s: text */
					sprintf( __( '%1$s contains %2$s' ), field, anyOf );
		case 'starts_with':
			return negate
				? /* translators: %1$s: request field, e.g. "the path", %2$s: text */
					sprintf( __( '%1$s doesn’t start with %2$s' ), field, anyOf )
				: /* translators: %1$s: request field, e.g. "the path", %2$s: text */
					sprintf( __( '%1$s starts with %2$s' ), field, anyOf );
		case 'ends_with':
			return negate
				? /* translators: %1$s: request field, e.g. "the path", %2$s: text */
					sprintf( __( '%1$s doesn’t end with %2$s' ), field, anyOf )
				: /* translators: %1$s: request field, e.g. "the path", %2$s: text */
					sprintf( __( '%1$s ends with %2$s' ), field, anyOf );
		case 'wildcard':
			return negate
				? /* translators: %1$s: request field, e.g. "the path", %2$s: pattern, e.g. /blog/* */
					sprintf( __( '%1$s doesn’t match %2$s' ), field, anyOf )
				: /* translators: %1$s: request field, e.g. "the path", %2$s: pattern, e.g. /blog/* */
					sprintf( __( '%1$s matches %2$s' ), field, anyOf );
		case 'exists':
			return negate
				? /* translators: %s: request field, e.g. "the referrer" */
					sprintf( __( '%s is missing' ), field )
				: /* translators: %s: request field, e.g. "the referrer" */
					sprintf( __( '%s is present' ), field );
		default:
			return field;
	}
}

function describeConditions(
	conditions: unknown,
	logic: unknown,
	locale: string,
	isGroup = false
): string {
	if ( ! Array.isArray( conditions ) || conditions.length === 0 ) {
		return '';
	}
	const parts = conditions
		.filter( isRecord )
		.map( ( condition ) => describeCondition( condition as Condition, locale ) );
	const joined = formatList( parts, locale, logic === 'any' ? 'disjunction' : 'conjunction' );
	return isGroup && parts.length > 1 ? `(${ joined })` : joined;
}

function withConditions( action: string, conditions: string ): string {
	if ( ! conditions ) {
		return action;
	}
	return sprintf(
		/* translators: %1$s: what the rule does, e.g. "Skip the edge cache", %2$s: when it applies, e.g. "the path is /wp-login.php" */
		__( '%1$s where %2$s' ),
		action,
		conditions
	);
}

/**
 * A plain-language sentence for what a rule does, built from its definition, such as
 * "Skip the edge cache where the path is /wp-login.php".
 */
export function describeRule(
	rule: Pick< EdgeRule, 'rule_key' | 'rule_name' | 'rule_definition' >,
	locale: string
): string {
	const input = isRecord( rule.rule_definition?.input ) ? rule.rule_definition.input : {};
	const conditions = describeConditions( input.conditions, input.condition_logic, locale );
	const list = ( value: unknown ) => formatList( asStrings( value ), locale, 'conjunction' );

	switch ( rule.rule_key ) {
		case 'managed.security_fence':
			return withConditions(
				input.action === 'challenge' ? __( 'Challenge requests' ) : __( 'Block requests' ),
				conditions
			);
		case 'managed.ip_allowlist':
			return withConditions(
				input.action === 'allow'
					? /* translators: %s: list of IP addresses or ranges */
						sprintf( __( 'Let %s skip the other security rules' ), list( input.ips ) )
					: /* translators: %s: list of IP addresses or ranges */
						sprintf( __( 'Let %s skip challenges' ), list( input.ips ) ),
				conditions
			);
		case 'managed.redirect': {
			const target = String( input.target_url ?? '' );
			return conditions
				? sprintf(
						/* translators: %1$s: when the rule applies, e.g. "the path is /old", %2$s: target URL */
						__( 'Redirect requests where %1$s to %2$s' ),
						conditions,
						target
					)
				: sprintf(
						/* translators: %s: target URL */
						__( 'Redirect requests to %s' ),
						target
					);
		}
		case 'managed.rewrite': {
			const path = typeof input.path === 'string' && input.path ? input.path : null;
			const query = typeof input.query === 'string' && input.query ? input.query : null;
			let action: string;
			if ( path && query ) {
				/* translators: %1$s: URL path, %2$s: query string */
				action = sprintf( __( 'Serve %1$s?%2$s' ), path, query );
			} else if ( path ) {
				/* translators: %s: URL path */
				action = sprintf( __( 'Serve %s' ), path );
			} else {
				/* translators: %s: query string */
				action = sprintf( __( 'Change the query string to %s' ), query ?? '' );
			}
			return withConditions( action, conditions );
		}
		case 'managed.request_header':
		case 'managed.response_header': {
			const isRequest = rule.rule_key === 'managed.request_header';
			const headers = list( input.header );
			let action: string;
			if ( input.operation === 'remove' ) {
				const isSingle = 1 === asStrings( input.header ).length;
				if ( isRequest && isSingle ) {
					action = sprintf(
						/* translators: %s: an HTTP header name */
						__( 'Remove the %s request header' ),
						headers
					);
				} else if ( isRequest ) {
					/* translators: %s: a list of HTTP header names */
					action = sprintf( __( 'Remove the %s request headers' ), headers );
				} else if ( isSingle ) {
					action = sprintf(
						/* translators: %s: an HTTP header name */
						__( 'Remove the %s response header' ),
						headers
					);
				} else {
					/* translators: %s: a list of HTTP header names */
					action = sprintf( __( 'Remove the %s response headers' ), headers );
				}
			} else {
				action = isRequest
					? sprintf(
							/* translators: %1$s: HTTP header name, %2$s: header value */
							__( 'Set the %1$s request header to %2$s' ),
							headers,
							String( input.value ?? '' )
						)
					: sprintf(
							/* translators: %1$s: HTTP header name, %2$s: header value */
							__( 'Set the %1$s response header to %2$s' ),
							headers,
							String( input.value ?? '' )
						);
			}
			return withConditions( action, conditions );
		}
		case 'managed.cache_bypass':
			return withConditions( __( 'Skip the edge cache' ), conditions );
		case 'managed.cache_ignore_args':
			return withConditions(
				/* translators: %s: list of query parameter names, e.g. "utm_source and gclid" */
				sprintf( __( 'Ignore %s in the edge cache' ), list( input.args ) ),
				conditions
			);
		case 'managed.block_ai_crawlers':
			return __( 'Block AI crawlers' );
		case 'managed.challenge_ai_crawlers':
			return __( 'Challenge AI crawlers' );
		case 'managed.block_bad_asns':
			return __( 'Block networks known for abusive traffic' );
		default:
			return withConditions( rule.rule_name, conditions );
	}
}

/**
 * What a rule type does, for choosing one. Falls back to the catalog's description,
 * which isn't translated.
 */
export function getRuleTypeDescription( ruleKey: string, fallback = '' ): string {
	switch ( ruleKey ) {
		case 'managed.redirect':
			return __( 'Send visitors from one URL to another, such as an old page to its new address.' );
		case 'managed.rewrite':
			return __(
				'Show visitors a different page or query string, while the address in their browser stays the same.'
			);
		case 'managed.request_header':
			return __(
				'Set or remove a header on requests before they reach your site, for example to tell your code which country a visitor is in.'
			);
		case 'managed.response_header':
			return __(
				'Set or remove a header on what your site sends back, for example to keep some pages out of search results.'
			);
		case 'managed.cache_bypass':
			return __(
				'Never cache matching pages at the edge, so every visitor gets a fresh copy from your site.'
			);
		case 'managed.cache_ignore_args':
			return __(
				'Cache pages that differ only by tracking parameters, such as utm_source or gclid, as one page.'
			);
		case 'managed.ip_allowlist':
			return __(
				'Let IP addresses you trust, such as your office or your tools, skip browser checks or your other security rules.'
			);
		case 'managed.security_fence':
			return __(
				'Block requests, or make them pass a browser check, by country, IP address, network or other details.'
			);
		case 'managed.block_ai_crawlers':
			return __( 'Block known AI crawlers, so they can’t read your site.' );
		case 'managed.challenge_ai_crawlers':
			return __(
				'Make known AI crawlers pass a browser check first. People visiting in a browser pass it without noticing.'
			);
		default:
			return fallback;
	}
}

/**
 * The name of a rule's type, such as "Redirect".
 */
export function getRuleTypeLabel( ruleKey: string ): string {
	switch ( ruleKey ) {
		case 'managed.security_fence':
			return __( 'Block or challenge' );
		case 'managed.ip_allowlist':
			return __( 'IP allowlist' );
		case 'managed.redirect':
			return __( 'Redirect' );
		case 'managed.rewrite':
			return __( 'Rewrite' );
		case 'managed.request_header':
			return __( 'Request header' );
		case 'managed.response_header':
			return __( 'Response header' );
		case 'managed.cache_bypass':
			return __( 'Cache bypass' );
		case 'managed.cache_ignore_args':
			return __( 'Ignore query parameters in cache' );
		case 'managed.block_ai_crawlers':
			return __( 'Block AI crawlers' );
		case 'managed.challenge_ai_crawlers':
			return __( 'Challenge AI crawlers' );
		case 'managed.block_bad_asns':
			return __( 'Block known bad networks' );
		default:
			return ruleKey;
	}
}
