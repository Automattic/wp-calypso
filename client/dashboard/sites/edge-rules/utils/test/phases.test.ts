import { groupRulesByPhase } from '../phases';
import type { EdgeRule } from '@automattic/api-core';

const rule = ( id: number, phase: string, rule_order: number ) =>
	( {
		atomic_edge_rule_id: id,
		phase,
		phase_label: phase.toUpperCase(),
		rule_order,
	} ) as EdgeRule;

describe( 'groupRulesByPhase', () => {
	test( 'groups rules by phase in the order the edge runs them, each sorted by rule order', () => {
		const groups = groupRulesByPhase( [
			rule( 1, 'cache', 100 ),
			rule( 2, 'security', 200 ),
			rule( 3, 'redirect', 100 ),
			rule( 4, 'security', 50 ),
			rule( 5, 'unknown_phase', 1 ),
		] );

		expect( groups.map( ( g ) => g.phase ) ).toEqual( [
			'redirect',
			'security',
			'cache',
			'unknown_phase',
		] );
		expect( groups[ 1 ].label ).toBe( 'SECURITY' );
		expect( groups[ 1 ].rules.map( ( r ) => r.atomic_edge_rule_id ) ).toEqual( [ 4, 2 ] );
	} );
} );
