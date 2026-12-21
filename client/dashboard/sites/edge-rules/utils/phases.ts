import { __ } from '@wordpress/i18n';
import type { EdgeRule } from '@automattic/api-core';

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

export interface EdgeRulePhaseGroup {
	phase: string;
	label: string;
	rules: EdgeRule[];
}

function phaseIndex( phase: string ) {
	const index = PHASE_ORDER.indexOf( phase );
	return index === -1 ? PHASE_ORDER.length : index;
}

/**
 * Groups rules by phase, in the order the edge runs them, and sorts each group by
 * `rule_order`.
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
			rules: [ ...group.rules ].sort(
				( a, b ) => a.rule_order - b.rule_order || a.atomic_edge_rule_id - b.atomic_edge_rule_id
			),
		} ) );
}

export function getPhaseDescription( phase: string ): string {
	return FIRST_MATCH_PHASES.includes( phase )
		? __( 'Rules run from the top. The first one that matches a request acts on it.' )
		: __( 'Every rule that matches a request applies to it.' );
}
