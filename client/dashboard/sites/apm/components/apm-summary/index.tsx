import { type Site } from '@automattic/api-core';
import { Icon } from '@wordpress/components';
import { __ } from '@wordpress/i18n';
import { chartBar } from '@wordpress/icons';
import { Stack } from '@wordpress/ui';
import RouterLinkSummaryButton from '../../../../components/router-link-summary-button';
import { UnreleasedBadge } from '../../../../components/unreleased-badge';
import { hasBackendAccess } from '../../utils/backend-access';
import type { Density } from '@automattic/components/src/summary-button/types';

export default function ApmSettingsSummary( { site, density }: { site: Site; density?: Density } ) {
	const canView = hasBackendAccess( site.plan?.product_slug );

	const getBadge = () => {
		if ( ! canView ) {
			return [];
		}

		if ( site.options?.apm_enabled ) {
			return [
				{
					text: __( 'Enabled' ),
					intent: 'stable' as const,
				},
			];
		}

		return [
			{
				text: __( 'Disabled' ),
			},
		];
	};

	return (
		<RouterLinkSummaryButton
			to={ `/sites/${ site.slug }/settings/apm` }
			title={
				<Stack gap="sm" align="center" justify="flex-start" render={ <span /> }>
					<span>{ __( 'Application Performance Monitoring' ) }</span>
					<UnreleasedBadge />
				</Stack>
			}
			density={ density }
			decoration={ <Icon icon={ chartBar } /> }
			badges={ getBadge() }
		/>
	);
}
