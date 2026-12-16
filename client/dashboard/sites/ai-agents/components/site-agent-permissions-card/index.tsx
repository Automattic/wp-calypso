import { Icon, ToggleControl } from '@wordpress/components';
import { __ } from '@wordpress/i18n';
import { pencil, seen } from '@wordpress/icons';
import { Card, CardBody, CardDivider } from '../../../../components/card';
import RouterLinkSummaryButton from '../../../../components/router-link-summary-button';
import type { useSiteAgentPermissions } from '../../hooks/use-site-agent-permissions';

import './style.scss';

/**
 * Renders the switch that lets connected agents access a site, with links to its Read and Write permissions.
 */
export default function SiteAgentPermissionsCard( {
	basePath,
	permissions,
}: {
	basePath: string;
	permissions: ReturnType< typeof useSiteAgentPermissions >;
} ) {
	const { isMcpEnabled, setMcpEnabled, isSaving, readBadge, writeBadge } = permissions;

	return (
		<Card className="site-agent-permissions-card">
			<CardBody>
				<ToggleControl
					__nextHasNoMarginBottom
					checked={ isMcpEnabled }
					disabled={ isSaving }
					label={ __( 'Allow connected agents' ) }
					onChange={ setMcpEnabled }
				/>
			</CardBody>
			{ isMcpEnabled && (
				<>
					<CardDivider />
					<RouterLinkSummaryButton
						to={ `${ basePath }/read` }
						density="medium"
						title={ __( 'Read' ) }
						decoration={ <Icon icon={ seen } size={ 24 } /> }
						badges={ [ readBadge ] }
					/>
					<RouterLinkSummaryButton
						to={ `${ basePath }/write` }
						density="medium"
						title={ __( 'Write' ) }
						decoration={ <Icon icon={ pencil } size={ 24 } /> }
						badges={ [ writeBadge ] }
					/>
				</>
			) }
		</Card>
	);
}
