import { Icon } from '@wordpress/components';
import { __ } from '@wordpress/i18n';
import { desktop } from '@wordpress/icons';
import { Stack } from '@wordpress/ui';
import RouterLinkSummaryButton from '../../../../components/router-link-summary-button';
import { UnreleasedBadge } from '../../../../components/unreleased-badge';
import type { Density } from '@automattic/components/src/summary-button/types';

export default function SecuritySessionsSummary( { density }: { density?: Density } ) {
	return (
		<RouterLinkSummaryButton
			density={ density }
			to="/me/security/sessions"
			title={
				<Stack gap="sm" align="center" justify="flex-start" render={ <span /> }>
					<span>{ __( 'Active sessions' ) }</span>
					<UnreleasedBadge />
				</Stack>
			}
			description={ __( 'Review signed-in browsers, services, and authorized mobile apps.' ) }
			decoration={ <Icon icon={ desktop } /> }
		/>
	);
}
