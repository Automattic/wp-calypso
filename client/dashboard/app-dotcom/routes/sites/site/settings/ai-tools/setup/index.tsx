import { userSettingsQuery, siteBySlugQuery } from '@automattic/api-queries';
import { useSuspenseQuery } from '@tanstack/react-query';
import { __ } from '@wordpress/i18n';
import { Stack } from '@wordpress/ui';
import { getSiteLevelEnabled } from '../../../../../../../../me/mcp/utils';
import McpSetupInstructions from '../../../../../../../account/mcp/components/mcp-setup-instructions';
import Breadcrumbs from '../../../../../../../app/breadcrumbs';
import { Card, CardBody } from '../../../../../../../components/card';
import ComponentViewTracker from '../../../../../../../components/component-view-tracker';
import { PageHeader } from '../../../../../../../components/page-header';
import PageLayout from '../../../../../../../components/page-layout';
import RouterLinkButton from '../../../../../../../components/router-link-button';
import { SectionHeader } from '../../../../../../../components/section-header';
import { Text } from '../../../../../../../components/text';

export default function SiteSettingsAIToolsSetupScreen( { siteSlug }: { siteSlug: string } ) {
	const { data: site } = useSuspenseQuery( siteBySlugQuery( siteSlug ) );
	const { data: userSettings } = useSuspenseQuery( userSettingsQuery() );

	const isSiteMcpEnabled = getSiteLevelEnabled( userSettings || {}, site.ID );

	if ( ! isSiteMcpEnabled ) {
		return (
			<PageLayout
				size="small"
				header={
					<PageHeader
						title={ __( 'Connect AI agent' ) }
						description={ __( 'Get instructions for connecting your AI agent.' ) }
						prefix={ <Breadcrumbs length={ 3 } /> }
					/>
				}
			>
				<ComponentViewTracker eventName="calypso_dashboard_site_ai_tools_setup_view" />
				<Card>
					<CardBody>
						<Stack direction="column" gap="lg">
							<SectionHeader level={ 3 } title={ __( 'Setup Required' ) } />
							<Stack direction="column" gap="lg">
								<Text tone="muted" render={ <p /> }>
									{ __( 'MCP access is not enabled for this site.' ) }
								</Text>
								<Text tone="muted" render={ <p /> }>
									{ __( 'Enable MCP access for this site before connecting your AI agent.' ) }
								</Text>
								<RouterLinkButton
									to={ `/sites/${ siteSlug }/settings/ai-tools` }
									variant="primary"
									className="mcp-setup__action-button"
								>
									{ __( 'Go to Site MCP settings' ) }
								</RouterLinkButton>
							</Stack>
						</Stack>
					</CardBody>
				</Card>
			</PageLayout>
		);
	}

	return (
		<PageLayout
			size="small"
			header={
				<PageHeader
					title={ __( 'Connect AI agent' ) }
					description={ __( 'Get instructions for connecting your AI agent.' ) }
					prefix={ <Breadcrumbs length={ 3 } /> }
				/>
			}
		>
			<ComponentViewTracker eventName="calypso_dashboard_site_ai_tools_setup_view" />
			<McpSetupInstructions />
		</PageLayout>
	);
}
