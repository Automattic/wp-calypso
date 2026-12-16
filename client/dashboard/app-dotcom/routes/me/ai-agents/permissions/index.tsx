import {
	userPreferenceMutation,
	userPreferenceQuery,
	userSettingsQuery,
} from '@automattic/api-queries';
import config from '@automattic/calypso-config';
import { formatNumber } from '@automattic/number-formatters';
import { useMutation, useSuspenseQuery } from '@tanstack/react-query';
import { Icon, ToggleControl } from '@wordpress/components';
import { __, _n, sprintf } from '@wordpress/i18n';
import { seen, pencil, notAllowed, globe } from '@wordpress/icons';
import { useMcpTracksAudienceProps } from '../../../../../../me/mcp/tracks';
import {
	getAccountMcpAbilities,
	getDisabledSiteIds,
	getEnabledSiteIds,
} from '../../../../../../me/mcp/utils';
import { useMcpAccountAccess } from '../../../../../account/mcp/hooks/use-mcp-account-access';
import { isWriteTool } from '../../../../../account/mcp/utils/categories';
import { useAnalytics } from '../../../../../app/analytics';
import Breadcrumbs from '../../../../../app/breadcrumbs';
import { withSnackbar } from '../../../../../app/snackbars/with-snackbar';
import { Card, CardBody, CardDivider } from '../../../../../components/card';
import ComponentViewTracker from '../../../../../components/component-view-tracker';
import { PageHeader } from '../../../../../components/page-header';
import PageLayout from '../../../../../components/page-layout';
import RouterLinkSummaryButton from '../../../../../components/router-link-summary-button';

import './style.scss';

interface McpAbility {
	title: string;
	description: string;
	enabled: boolean;
	category?: string;
	category_label?: string;
	type?: string;
	readonly?: boolean;
	visible?: boolean;
	annotations?: Record< string, unknown >;
}

function getReadBadge( tools: Array< [ string, McpAbility ] > ) {
	if ( tools.length === 0 ) {
		return { text: __( 'All enabled' ), intent: 'stable' as const };
	}
	const enabledCount = tools.filter( ( [ , tool ] ) => tool.enabled ).length;
	if ( enabledCount === tools.length ) {
		return { text: __( 'All enabled' ), intent: 'stable' as const };
	}
	if ( enabledCount === 0 ) {
		return { text: __( 'None enabled' ), intent: 'none' as const };
	}
	return {
		/* translators: %1$d is the number of enabled tools, %2$d is the total number of tools */
		text: sprintf( __( '%1$d of %2$d enabled' ), enabledCount, tools.length ),
		intent: 'informational' as const,
	};
}

function getWriteBadge( tools: Array< [ string, McpAbility ] > ) {
	if ( tools.length === 0 ) {
		return { text: __( 'All enabled' ), intent: 'stable' as const };
	}
	const enabledCount = tools.filter( ( [ , tool ] ) => tool.enabled ).length;
	if ( enabledCount === tools.length ) {
		return { text: __( 'All enabled' ), intent: 'stable' as const };
	}
	if ( enabledCount === 0 ) {
		return { text: __( 'Disabled' ), intent: 'none' as const };
	}
	return {
		/* translators: %1$d is the number of enabled tools, %2$d is the total number of tools */
		text: sprintf( __( '%1$d of %2$d enabled' ), enabledCount, tools.length ),
		intent: 'informational' as const,
	};
}

export default function AgentsPermissionsScreen() {
	const { recordTracksEvent } = useAnalytics();
	const tracksAudienceProps = useMcpTracksAudienceProps();
	const { data: userSettings } = useSuspenseQuery( userSettingsQuery() );
	const { mcpEnabled, setMcpEnabled, isSaving } = useMcpAccountAccess();
	const { data: isWebMcpDisabled } = useSuspenseQuery(
		userPreferenceQuery( 'agents-manager-webmcp-disabled' )
	);
	const mcpAbilities = getAccountMcpAbilities( userSettings || {} );
	const availableTools = (
		Object.entries( mcpAbilities ) as Array< [ string, McpAbility ] >
	 ).filter( ( [ , tool ] ) => tool.visible !== false );

	const readTools = availableTools.filter( ( [ toolId, tool ] ) => ! isWriteTool( toolId, tool ) );
	const writeTools = availableTools.filter( ( [ toolId, tool ] ) => isWriteTool( toolId, tool ) );

	const disabledSiteIds = getDisabledSiteIds( userSettings || {} );
	const enabledSiteIds = getEnabledSiteIds( userSettings || {} );

	const exceptionCount = disabledSiteIds.length;
	const exceptionBadge =
		exceptionCount > 0
			? {
					text: sprintf(
						/* translators: %s is the formatted number of sites */
						_n( '%s site', '%s sites', exceptionCount ),
						formatNumber( exceptionCount )
					),
					intent: 'low' as const,
				}
			: { text: __( 'No exceptions' ), intent: 'none' as const };

	const addSiteBadge =
		enabledSiteIds.length > 0
			? {
					text: sprintf(
						/* translators: %s is the formatted number of sites */
						_n( '%s site', '%s sites', enabledSiteIds.length ),
						formatNumber( enabledSiteIds.length )
					),
					intent: 'stable' as const,
				}
			: { text: __( 'No sites added' ), intent: 'none' as const };

	const readBadge = getReadBadge( readTools );
	const writeBadge = getWriteBadge( writeTools );

	const webMcpMutation = useMutation(
		withSnackbar( userPreferenceMutation( 'agents-manager-webmcp-disabled' ), {
			success: __( 'Settings saved.' ),
			error: __( 'Failed to save settings.' ),
		} )
	);

	const handleWebMcpToggle = ( enabled: boolean ) => {
		webMcpMutation.mutate( ! enabled, {
			onSuccess: () => {
				recordTracksEvent( 'calypso_dashboard_mcp_site_tools_toggled', {
					...tracksAudienceProps,
					enabled,
				} );
			},
		} );
	};

	if ( ! config.isEnabled( 'mcp-settings' ) ) {
		return null;
	}

	return (
		<PageLayout
			size="small"
			header={
				<PageHeader
					title={ __( 'Permissions' ) }
					description={ __(
						'Control how connected agents interact with your WordPress.com account and sites.'
					) }
					prefix={ <Breadcrumbs length={ 2 } /> }
				/>
			}
		>
			<ComponentViewTracker
				eventName="calypso_dashboard_mcp_view"
				properties={ tracksAudienceProps }
			/>
			<Card className="mcp-preferences__access-card">
				<CardBody>
					<ToggleControl
						__nextHasNoMarginBottom
						checked={ mcpEnabled }
						disabled={ isSaving }
						label={ __( 'Allow access' ) }
						onChange={ ( checked ) => setMcpEnabled( checked ) }
					/>
				</CardBody>

				{ mcpEnabled && (
					<>
						<CardDivider />
						<RouterLinkSummaryButton
							to="/me/ai-agents/permissions/read"
							density="medium"
							title={ __( 'Read' ) }
							decoration={ <Icon icon={ seen } size={ 24 } /> }
							badges={ [ readBadge ] }
						/>
						<RouterLinkSummaryButton
							to="/me/ai-agents/permissions/write"
							density="medium"
							title={ __( 'Write' ) }
							decoration={ <Icon icon={ pencil } size={ 24 } /> }
							badges={ [ writeBadge ] }
						/>
						<RouterLinkSummaryButton
							to="/me/ai-agents/permissions/sites"
							density="medium"
							title={ __( 'Site exceptions' ) }
							decoration={ <Icon icon={ notAllowed } size={ 24 } /> }
							badges={ [ exceptionBadge ] }
						/>
					</>
				) }
				{ ! mcpEnabled && (
					<>
						<CardDivider />
						<RouterLinkSummaryButton
							to="/me/ai-agents/permissions/sites"
							density="medium"
							title={ __( 'Add to specific sites' ) }
							decoration={ <Icon icon={ globe } size={ 24 } /> }
							badges={ [ addSiteBadge ] }
						/>
					</>
				) }
			</Card>
			<Card>
				<CardBody>
					<ToggleControl
						__nextHasNoMarginBottom
						checked={ ! isWebMcpDisabled }
						disabled={ webMcpMutation.isPending }
						label={ __( 'Enable site tools for AI agents' ) }
						help={ __(
							'AI agents in your browser, like ChatGPT, can use WebMCP to work on the pages you open.'
						) }
						onChange={ handleWebMcpToggle }
					/>
				</CardBody>
			</Card>
		</PageLayout>
	);
}
