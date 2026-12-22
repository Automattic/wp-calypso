import { __ } from '@wordpress/i18n';
import { STARTS_WITH_ANY_OP } from './rule-form';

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

export function getOperatorLabel( op: string ): string {
	switch ( op ) {
		case 'eq':
			return __( 'is' );
		case 'in':
			return __( 'is one of' );
		case 'in_cidr':
			return __( 'is in the range' );
		case 'contains':
			return __( 'contains' );
		case 'starts_with':
			return __( 'starts with' );
		case STARTS_WITH_ANY_OP:
			return __( 'starts with one of' );
		case 'ends_with':
			return __( 'ends with' );
		case 'wildcard':
			return __( 'matches the pattern' );
		case 'exists':
			return __( 'is present' );
		default:
			return op;
	}
}

/**
 * Operators the condition builder offers for a field. `neq` is left out: Not with `eq`
 * says the same. `starts with one of` is added where a rule takes condition groups.
 */
export function getOperatorsForField( ops: string[] = [], allowGroups = false ): string[] {
	return ops
		.filter( ( op ) => op !== 'neq' )
		.flatMap( ( op ) =>
			allowGroups && op === 'starts_with' ? [ op, STARTS_WITH_ANY_OP ] : [ op ]
		);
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
