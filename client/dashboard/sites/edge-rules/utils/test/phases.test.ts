import { groupRulesByPhase } from '../phases';
import type { EdgeRule } from '@automattic/api-core';

const rule = ( id: number, phase: string, rule_order: number, fields: Partial< EdgeRule > = {} ) =>
	( {
		atomic_edge_rule_id: id,
		phase,
		phase_label: phase.toUpperCase(),
		rule_order,
		scope: 'site',
		owner: 'client',
		...fields,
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

	const mixedRules = ( phase: string ) => [
		rule( 1, phase, 0, { scope: 'client' } ),
		rule( 2, phase, 0 ),
		rule( 3, phase, 100, { scope: 'domain' } ),
		rule( 4, phase, 500, { scope: 'client', owner: 'wpcloud' } ),
		rule( 5, phase, 0, { scope: 'platform', owner: 'sysops' } ),
		rule( 6, phase, 100 ),
		rule( 7, phase, 0 ),
	];

	test.each( [ 'security', 'redirect' ] )(
		'puts WP Cloud’s %s rules first, then sorts by scope, rule order and ID',
		( phase ) => {
			const [ { rules } ] = groupRulesByPhase( mixedRules( phase ) );
			expect( rules.map( ( r ) => r.atomic_edge_rule_id ) ).toEqual( [ 5, 4, 3, 2, 7, 6, 1 ] );
		}
	);

	test( 'sorts cache rules without looking at their owner', () => {
		const [ { rules } ] = groupRulesByPhase( mixedRules( 'cache' ) );
		expect( rules.map( ( r ) => r.atomic_edge_rule_id ) ).toEqual( [ 5, 3, 2, 7, 6, 1, 4 ] );
	} );
} );
