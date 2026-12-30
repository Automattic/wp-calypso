import { __, sprintf } from '@wordpress/i18n';
import { takesContainsAny } from './condition-groups';
import { CONTAINS_ANY_OP, STARTS_WITH_ANY_OP } from './rule-form';

export function getFieldLabel( field: string ): string {
	switch ( field ) {
		case 'ip.src':
			return __( 'IP address' );
		case 'geo.country':
			return __( 'Country' );
		case 'geo.asn':
			return __( 'Network (ASN)' );
		case 'tls.ja3':
			return __( 'JA3 fingerprint' );
		case 'tls.ja4_stable':
			return __( 'JA4 fingerprint' );
		case 'http.method':
			return __( 'Request method' );
		case 'http.host':
			return __( 'Host' );
		case 'http.path':
			return __( 'Path' );
		case 'http.query':
			return __( 'Query string' );
		case 'http.uri':
			return __( 'URL' );
		case 'http.user_agent':
			return __( 'User agent' );
		case 'http.referer':
			return __( 'Referrer' );
		case 'http.header':
			return __( 'Header' );
		case 'http.cookie':
			return __( 'Cookie' );
		case 'http.query.param':
			return __( 'Query parameter' );
		case 'http.path.extension':
			return __( 'File extension' );
		default:
			return field;
	}
}

export function getKeyLabel( field: string ): string {
	switch ( field ) {
		case 'http.header':
			return __( 'Header name' );
		case 'http.cookie':
			return __( 'Cookie name' );
		case 'http.query.param':
			return __( 'Parameter name' );
		default:
			return __( 'Name' );
	}
}

export function getOperatorLabel( op: string, negate = false ): string {
	switch ( op ) {
		case 'eq':
			return negate ? __( 'is not' ) : __( 'is' );
		case 'in':
			return negate ? __( 'is none of' ) : __( 'is one of' );
		case 'in_cidr':
			return negate ? __( 'is not in the range' ) : __( 'is in the range' );
		case 'contains':
			return negate ? __( 'doesn’t contain' ) : __( 'contains' );
		case CONTAINS_ANY_OP:
			return negate ? __( 'contains none of' ) : __( 'contains one of' );
		case 'starts_with':
			return negate ? __( 'doesn’t start with' ) : __( 'starts with' );
		case STARTS_WITH_ANY_OP:
			return negate ? __( 'starts with none of' ) : __( 'starts with one of' );
		case 'ends_with':
			return negate ? __( 'doesn’t end with' ) : __( 'ends with' );
		case 'wildcard':
			return negate ? __( 'doesn’t match the pattern' ) : __( 'matches the pattern' );
		case 'exists':
			return negate ? __( 'is missing' ) : __( 'is present' );
		default:
			return negate
				? /* translators: %s: name of an operator, e.g. "contains" */
					sprintf( __( 'not: %s' ), op )
				: op;
	}
}

/**
 * Operators the condition builder offers for a field, each of them also negated. `neq` is
 * left out: `eq` negated says the same. So is `eq` for a country, which is picked from a
 * list. Where a rule takes condition groups, `starts with one of` is added, and for the
 * user agent also `contains one of`.
 */
export function getOperatorsForField(
	field: string,
	ops: string[] = [],
	allowGroups = false
): string[] {
	return ops
		.filter( ( op ) => op !== 'neq' && ! ( op === 'eq' && field === 'geo.country' ) )
		.flatMap( ( op ) => {
			if ( allowGroups && op === 'starts_with' ) {
				return [ op, STARTS_WITH_ANY_OP ];
			}
			if ( allowGroups && op === 'contains' && takesContainsAny( field ) ) {
				return [ op, CONTAINS_ANY_OP ];
			}
			return [ op ];
		} );
}

/**
 * The operator to use when a condition changes to another field: the current one where the
 * field takes it. A user agent is rarely matched whole, so it starts with a `contains`.
 */
export function getOperatorForNewField( field: string, ops: string[], currentOp: string ): string {
	const preferred =
		field === 'http.user_agent' ? [ CONTAINS_ANY_OP, 'contains', currentOp ] : [ currentOp ];
	return preferred.find( ( op ) => ops.includes( op ) ) ?? ops[ 0 ] ?? '';
}

/**
 * An example value for a condition, or `undefined` where none fits the operator.
 */
export function getValuePlaceholder( field: string, op: string ): string | undefined {
	const isExact = op === 'eq' || op === 'in';
	const isStart = op === 'starts_with' || op === STARTS_WITH_ANY_OP;
	const isPart = op === 'contains' || op === CONTAINS_ANY_OP;

	switch ( field ) {
		case 'ip.src':
			return op === 'in_cidr' ? '203.0.113.0/24' : '203.0.113.10';
		case 'geo.asn':
			return '64496';
		case 'http.method':
			return 'POST';
		case 'http.host':
			return isExact || isPart ? 'example.com' : undefined;
		case 'http.path':
			if ( op === 'wildcard' ) {
				return '/shop/*/reviews/';
			}
			return isExact || isStart || isPart ? '/my-account/' : undefined;
		case 'http.path.extension':
			return 'pdf';
		case 'http.query':
			return isExact || isStart || isPart ? 'lang=en' : undefined;
		case 'http.uri':
			return isExact || isStart || isPart ? '/shop/?color=blue' : undefined;
		case 'http.user_agent':
			return isPart ? 'AhrefsBot' : undefined;
		case 'http.referer':
			return isExact || isStart || isPart ? 'https://example.com/' : undefined;
		default:
			return undefined;
	}
}

/**
 * An example name for a header, cookie or query parameter.
 */
export function getKeyPlaceholder( field: string ): string | undefined {
	switch ( field ) {
		case 'http.header':
			return 'Accept-Language';
		case 'http.cookie':
			return 'session_id';
		case 'http.query.param':
			return 'utm_source';
		default:
			return undefined;
	}
}

/**
 * Labels for the impact badge, from the catalog's `risk`.
 */
export function getImpactBadge( risk: string ): {
	text: string;
	intent: 'high' | 'medium' | 'low' | 'none';
} {
	switch ( risk ) {
		case 'high':
			return { text: __( 'High impact' ), intent: 'high' };
		case 'medium':
			return { text: __( 'Medium impact' ), intent: 'medium' };
		case 'low':
			return { text: __( 'Low impact' ), intent: 'low' };
		default:
			return { text: risk, intent: 'none' };
	}
}
