import { __ } from '@wordpress/i18n';
import type { EdgeRule, EdgeRuleScope } from '@automattic/api-core';

/**
 * The order the edge runs phases in.
 */
const PHASE_ORDER = [
	'redirect',
	'rewrite',
	'security',
	'request_headers',
	'cache',
	'response_headers',
];

/**
 * Phases where the first matching rule ends the phase. In the others, every matching
 * rule applies.
 */
const FIRST_MATCH_PHASES = [ 'redirect', 'security' ];

/**
 * Phases where WP Cloud's own rules run before the client's, whatever their scope.
 */
const OWNER_FIRST_PHASES = [ 'redirect', 'rewrite', 'security' ];

/**
 * The scope whose rules win, first to last. It comes before `rule_order`.
 */
const SCOPE_ORDER: EdgeRuleScope[] = [ 'platform', 'domain', 'site', 'client' ];

export interface EdgeRulePhaseGroup {
	phase: string;
	label: string;
	rules: EdgeRule[];
}

function phaseIndex( phase: string ) {
	const index = PHASE_ORDER.indexOf( phase );
	return index === -1 ? PHASE_ORDER.length : index;
}

function scopeIndex( scope: EdgeRuleScope ) {
	const index = SCOPE_ORDER.indexOf( scope );
	return index === -1 ? SCOPE_ORDER.length : index;
}

function ownerIndex( rule: EdgeRule ) {
	return OWNER_FIRST_PHASES.includes( rule.phase ) && rule.owner === 'client' ? 1 : 0;
}

/**
 * Sorts rules of one phase so that the one that wins comes first. In phases where every
 * matching rule applies, that's the one whose value stands.
 */
function compareRules( a: EdgeRule, b: EdgeRule ) {
	return (
		ownerIndex( a ) - ownerIndex( b ) ||
		scopeIndex( a.scope ) - scopeIndex( b.scope ) ||
		a.rule_order - b.rule_order ||
		a.atomic_edge_rule_id - b.atomic_edge_rule_id
	);
}

/**
 * Groups rules by phase, in the order the edge runs them, with the rules that win first.
 */
export function groupRulesByPhase( rules: EdgeRule[] ): EdgeRulePhaseGroup[] {
	const groups = new Map< string, EdgeRulePhaseGroup >();

	for ( const rule of rules ) {
		const group = groups.get( rule.phase ) ?? {
			phase: rule.phase,
			label: rule.phase_label || rule.phase,
			rules: [],
		};
		group.rules.push( rule );
		groups.set( rule.phase, group );
	}

	return [ ...groups.values() ]
		.sort( ( a, b ) => phaseIndex( a.phase ) - phaseIndex( b.phase ) )
		.map( ( group ) => ( {
			...group,
			rules: [ ...group.rules ].sort( compareRules ),
		} ) );
}

export function getPhaseDescription( phase: string ): string {
	return FIRST_MATCH_PHASES.includes( phase )
		? __( 'Rules run from the top. The first one that matches a request acts on it.' )
		: __( 'Every rule that matches a request applies to it.' );
}
