import { __ } from '@wordpress/i18n';
import { Badge } from '@wordpress/ui';
import type { EdgeRule } from '@automattic/api-core';

type RuleStatus =
	'enabled' | 'enabling' | 'pausing' | 'paused' | 'disabling' | 'disabled' | 'invalid';

export function getRuleStatus(
	rule: Pick< EdgeRule, 'edge_state' | 'desired_state' >
): RuleStatus {
	// The API calls a rule paused by Pause all `suspended`. Resume all turns on only those rules.
	const isPaused = rule.desired_state === 'suspended';

	switch ( rule.edge_state ) {
		case 'invalid':
			return 'invalid';
		case 'pending':
			if ( rule.desired_state === 'enabled' ) {
				return 'enabling';
			}
			return isPaused ? 'pausing' : 'disabling';
		case 'live':
			return 'enabled';
		case 'disabled':
			return isPaused ? 'paused' : 'disabled';
		default:
			if ( rule.desired_state === 'enabled' ) {
				return 'enabled';
			}
			return isPaused ? 'paused' : 'disabled';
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
		case 'enabling':
			return <Badge intent="informational">{ __( 'Enabling…' ) }</Badge>;
		case 'pausing':
			return <Badge intent="informational">{ __( 'Pausing…' ) }</Badge>;
		case 'paused':
			return <Badge intent="draft">{ __( 'Paused' ) }</Badge>;
		case 'disabling':
			return <Badge intent="informational">{ __( 'Disabling…' ) }</Badge>;
		case 'disabled':
			return <Badge intent="draft">{ __( 'Disabled' ) }</Badge>;
		default:
			return <Badge intent="stable">{ __( 'Enabled' ) }</Badge>;
	}
}
