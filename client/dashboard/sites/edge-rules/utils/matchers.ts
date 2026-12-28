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
