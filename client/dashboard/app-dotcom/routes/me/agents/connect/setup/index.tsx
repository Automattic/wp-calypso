import { userSettingsQuery } from '@automattic/api-queries';
import { useSuspenseQuery } from '@tanstack/react-query';
import { __experimentalText as Text } from '@wordpress/components';
import { __ } from '@wordpress/i18n';
import { Stack } from '@wordpress/ui';
import { useMcpTracksAudienceProps } from '../../../../../../../me/mcp/tracks';
import { hasEnabledAccountTools } from '../../../../../../../me/mcp/utils';
import McpSetupInstructions from '../../../../../../account/mcp/components/mcp-setup-instructions';
import Breadcrumbs from '../../../../../../app/breadcrumbs';
import { Card, CardBody } from '../../../../../../components/card';
import ComponentViewTracker from '../../../../../../components/component-view-tracker';
import { PageHeader } from '../../../../../../components/page-header';
import PageLayout from '../../../../../../components/page-layout';
import RouterLinkButton from '../../../../../../components/router-link-button';
import { SectionHeader } from '../../../../../../components/section-header';

export default function AgentsConnectSetupScreen() {
	const { data: userSettings } = useSuspenseQuery( userSettingsQuery() );
	const tracksAudienceProps = useMcpTracksAudienceProps();

	const hasEnabledTools = hasEnabledAccountTools( userSettings || {} );

	if ( ! hasEnabledTools ) {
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
				<ComponentViewTracker
					eventName="calypso_dashboard_mcp_setup_view"
					properties={ tracksAudienceProps }
				/>
				<Card>
					<CardBody>
						<Stack direction="column" gap="lg">
							<SectionHeader level={ 3 } title={ __( 'Setup Required' ) } />
							<Stack direction="column" gap="lg">
								<Text as="p" variant="muted">
									{ __( 'No access is currently enabled for your account.' ) }
								</Text>
								<Text as="p" variant="muted">
									{ __(
										'Agent permissions define what your agent can do and see on your account. Turn on access in Agent permissions before setting up your agent.'
									) }
								</Text>
								<RouterLinkButton
									to="/me/agents/permissions"
									variant="primary"
									className="mcp-setup__action-button"
								>
									{ __( 'Go to Agent permissions' ) }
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
			<ComponentViewTracker
				eventName="calypso_dashboard_mcp_setup_view"
				properties={ tracksAudienceProps }
			/>
			<McpSetupInstructions />
		</PageLayout>
	);
}
