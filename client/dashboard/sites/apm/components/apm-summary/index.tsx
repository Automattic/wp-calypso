import { type Site } from '@automattic/api-core';
import { __experimentalHStack as HStack, Icon } from '@wordpress/components';
import { __ } from '@wordpress/i18n';
import { chartBar } from '@wordpress/icons';
import { InternalOnlyBadge } from '../../../../components/internal-only-badge';
import RouterLinkSummaryButton from '../../../../components/router-link-summary-button';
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
				<HStack as="span" spacing={ 2 } justify="flex-start" expanded={ false }>
					<span>{ __( 'Application Performance Monitoring' ) }</span>
					<InternalOnlyBadge />
				</HStack>
			}
			density={ density }
			decoration={ <Icon icon={ chartBar } /> }
			badges={ getBadge() }
		/>
	);
}
