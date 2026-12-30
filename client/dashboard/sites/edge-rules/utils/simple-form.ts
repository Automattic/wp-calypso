import { fitsInList } from './list-values';
import { CONTAINS_ANY_OP } from './rule-form';
import type { RulePresetId } from './presets';
import type { RuleFormData } from './rule-form';

/**
 * Presets with a form of their own instead of the condition builder.
 */
export type SimpleForm = Extract<
	RulePresetId,
	'block_bot' | 'countries' | 'redirect_old_url' | 'block_ips' | 'never_cache'
>;

/**
 * The simple form that can show everything a rule matches on, or `null` when only the
 * condition builder can. Presets aren't saved, so it goes by the conditions.
 */
export function getSimpleForm( {
	ruleKey,
	conditions,
}: Pick< RuleFormData, 'ruleKey' | 'conditions' > ): SimpleForm | null {
	const [ condition ] = conditions;
	if ( conditions.length !== 1 || condition.negate ) {
		return null;
	}
	const { field, op, value } = condition;

	switch ( ruleKey ) {
		case 'managed.redirect':
			return field === 'http.path' && op === 'eq' ? 'redirect_old_url' : null;
		case 'managed.cache_bypass':
			return field === 'http.path' && [ 'eq', 'starts_with' ].includes( op ) ? 'never_cache' : null;
		case 'managed.security_fence':
			if ( field === 'geo.country' && op === 'in' ) {
				return 'countries';
			}
			if ( field === 'ip.src' && op === 'in_cidr' ) {
				return 'block_ips';
			}
			if (
				field === 'http.user_agent' &&
				( op === CONTAINS_ANY_OP || ( op === 'contains' && fitsInList( [ value ] ) ) )
			) {
				return 'block_bot';
			}
			return null;
		default:
			return null;
	}
}
