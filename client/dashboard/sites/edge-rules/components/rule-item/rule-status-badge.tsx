import { __ } from '@wordpress/i18n';
import { Badge } from '@wordpress/ui';
import type { EdgeRule } from '@automattic/api-core';

type RuleStatus = 'active' | 'activating' | 'pausing' | 'paused' | 'invalid';

export function getRuleStatus(
	rule: Pick< EdgeRule, 'edge_state' | 'desired_state' >
): RuleStatus {
	switch ( rule.edge_state ) {
		case 'invalid':
			return 'invalid';
		case 'pending':
			return rule.desired_state === 'disabled' ? 'pausing' : 'activating';
		case 'live':
			return 'active';
		case 'disabled':
			return 'paused';
		default:
			return rule.desired_state === 'disabled' ? 'paused' : 'active';
	}
}

export default function RuleStatusBadge( {
	rule,
}: {
	rule: Pick< EdgeRule, 'edge_state' | 'desired_state' >;
} ) {
	switch ( getRuleStatus( rule ) ) {
		case 'invalid':
			return <Badge intent="high">{ __( 'Invalid' ) }</Badge>;
		case 'activating':
			return <Badge intent="informational">{ __( 'Activating…' ) }</Badge>;
		case 'pausing':
			return <Badge intent="informational">{ __( 'Pausing…' ) }</Badge>;
		case 'paused':
			return <Badge intent="draft">{ __( 'Paused' ) }</Badge>;
		default:
			return <Badge intent="stable">{ __( 'Active' ) }</Badge>;
	}
}
