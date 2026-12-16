import { userSettingsQuery, siteBySlugQuery } from '@automattic/api-queries';
import { useSuspenseQuery } from '@tanstack/react-query';
import { __experimentalText as Text } from '@wordpress/components';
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

export default function SiteSettingsAIToolsSetupScreen( {
	siteSlug,
	permissionsPath = `/sites/${ siteSlug }/ai-agents/permissions`,
}: {
	siteSlug: string;
	permissionsPath?: string;
} ) {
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
								<Text as="p" variant="muted">
									{ __( 'Connected agents can’t access this site yet.' ) }
								</Text>
								<Text as="p" variant="muted">
									{ __( 'Allow connected agents in Permissions before connecting your AI agent.' ) }
								</Text>
								<RouterLinkButton
									to={ permissionsPath }
									variant="primary"
									className="mcp-setup__action-button"
								>
									{ __( 'Go to Permissions' ) }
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
