import { __ } from '@wordpress/i18n';
import { Link } from '@wordpress/ui';
import { useAnalytics } from '../../../../app/analytics';
import { Text } from '../../../../components/text';
import { getFinishSetupUrl } from '../../../utils/wow-funnel';
import type { WowFunnelPendingSite } from '@automattic/api-core';

export function PlanAwaitingCheckout( { pending }: { pending: WowFunnelPendingSite } ) {
	const { recordTracksEvent } = useAnalytics();

	return (
		<Text>
			<Link
				openInNewTab
				href={ getFinishSetupUrl( pending ) }
				onClick={ () =>
					recordTracksEvent( 'calypso_dashboard_sites_plan_finish_setup_click', {
						surface: 'dashboard-sites-list',
						funnel: pending.funnel_slug,
					} )
				}
			>
				{ __( 'Finish setup' ) }
			</Link>
		</Text>
	);
}
