import { isIpInRange } from './ip';
import { splitList } from './list-values';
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

/**
 * `match` when a rule could block the person adding it: a block rule whose IP and country
 * conditions all match them. `unknown` when none rules them out but some can't be checked,
 * such as while their country isn't known, or a condition on their network. Rules that match only on other fields, such as a
 * path, are left alone: they block everyone the same way.
 */
export type LockoutRisk = 'match' | 'unknown' | null;

export function getLockoutRisk( data: RuleFormData, visitor: Visitor ): LockoutRisk {
	if ( data.ruleKey !== 'managed.security_fence' || data.action !== 'block' ) {
		return null;
	}
	const results = data.conditions
		.filter( ( condition ) => VISITOR_FIELDS.includes( condition.field ) )
		.map( ( condition ) => matchesVisitor( condition, visitor ) );
	if ( results.length === 0 || results.includes( false ) ) {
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
