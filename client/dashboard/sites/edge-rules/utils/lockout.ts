import { isIpInRange } from './ip';
import { STARTS_WITH_ANY_OP, splitList } from './rule-form';
import type { ConditionDraft, RuleFormData } from './rule-form';

export interface Visitor {
	ip?: string;
	country?: string;
}

// The visitor's network isn't known, so a `geo.asn` condition is never ruled out.
const VISITOR_FIELDS = [ 'ip.src', 'geo.country', 'geo.asn' ];

/**
 * Whether a condition matches the visitor: `null` when it can't tell.
 */
function matchesVisitor( condition: ConditionDraft, visitor: Visitor ): boolean | null {
	const values = splitList( condition.value );
	let matches: boolean | null = null;

	if ( condition.field === 'ip.src' && visitor.ip ) {
		const results = values.map( ( value ) => isIpInRange( visitor.ip as string, value ) );
		if ( results.includes( true ) ) {
			matches = true;
		} else if ( results.every( ( result ) => result === false ) ) {
			matches = false;
		}
	} else if ( condition.field === 'geo.country' && visitor.country ) {
		const country = visitor.country.toUpperCase();
		matches = values.some( ( value ) => value.toUpperCase() === country );
	}

	if ( matches === null || ! [ 'eq', 'neq', 'in', 'in_cidr' ].includes( condition.op ) ) {
		return null;
	}
	return ( condition.op === 'neq' ) !== condition.negate ? ! matches : matches;
}

const ADMIN_PATHS = [ '/wp-admin', '/wp-admin/', '/wp-admin/index.php', '/wp-login.php' ];

function matchesPath( condition: ConditionDraft, path: string ): boolean {
	const value = condition.value.trim();
	const matches = () => {
		switch ( condition.op ) {
			case 'eq':
				return path === value;
			case 'neq':
				return path !== value;
			case 'in':
				return splitList( value ).includes( path );
			case 'starts_with':
				return path.startsWith( value );
			case STARTS_WITH_ANY_OP:
				return splitList( value ).some( ( start ) => path.startsWith( start ) );
			case 'ends_with':
				return path.endsWith( value );
			case 'contains':
				return path.includes( value );
			case 'wildcard': {
				const parts = value.split( '*' ).map( ( part ) => part.replace( /[^\w/]/g, '\\$&' ) );
				return new RegExp( `^${ parts.join( '.*' ) }$` ).test( path );
			}
			default:
				return false;
		}
	};
	return matches() !== condition.negate;
}

/**
 * Whether a rule that matches only on the path covers WordPress admin or the login page.
 */
function coversAdmin( conditions: ConditionDraft[] ): boolean {
	return (
		conditions.length > 0 &&
		conditions.every( ( condition ) => condition.field === 'http.path' ) &&
		ADMIN_PATHS.some( ( path ) =>
			conditions.every( ( condition ) => matchesPath( condition, path ) )
		)
	);
}

/**
 * `match` when a rule could block the person adding it: a block rule whose IP and country
 * conditions all match them. `unknown` when none rules them out but some can't be checked,
 * such as while their country isn't known, or a condition on their network. `admin` when it
 * blocks everyone from WordPress admin or the login page. Other rules that match only on
 * other fields, such as a path, are left alone: they block everyone the same way.
 */
export type LockoutRisk = 'match' | 'unknown' | 'admin' | null;

export function getLockoutRisk( data: RuleFormData, visitor: Visitor ): LockoutRisk {
	if ( data.ruleKey !== 'managed.security_fence' || data.action !== 'block' ) {
		return null;
	}
	const results = data.conditions
		.filter( ( condition ) => VISITOR_FIELDS.includes( condition.field ) )
		.map( ( condition ) => matchesVisitor( condition, visitor ) );
	if ( results.length === 0 ) {
		return coversAdmin( data.conditions ) ? 'admin' : null;
	}
	if ( results.includes( false ) ) {
		return null;
	}
	return results.includes( null ) ? 'unknown' : 'match';
}

/**
 * The visitor's IP address, as the server that loaded the page saw it.
 */
export function getVisitorIp(): string | undefined {
	return typeof window !== 'undefined' ? window.app?.clientIp || undefined : undefined;
}
