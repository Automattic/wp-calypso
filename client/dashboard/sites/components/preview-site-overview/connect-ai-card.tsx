import { mcpConnectionsQuery } from '@automattic/api-queries';
import { useQuery } from '@tanstack/react-query';
import {
	__experimentalHStack as HStack,
	__experimentalText as Text,
	__experimentalVStack as VStack,
	Button,
	FlexBlock,
} from '@wordpress/components';
import { useViewportMatch } from '@wordpress/compose';
import { __, sprintf } from '@wordpress/i18n';
import { external } from '@wordpress/icons';
import AgentLogo from '../../../account/mcp/components/agent-logo';
import { getConnectAgents } from '../../../account/mcp/utils/connect-agents';
import { useAnalytics } from '../../../app/analytics';
import { Card, CardBody } from '../../../components/card';
import Grid from '../../../components/grid';
import { SectionHeader } from '../../../components/section-header';
import type { Site } from '@automattic/api-core';

/** Whether the account has no AI tool connected to WordPress.com, once that is known. */
export function useShouldShowConnectAiCard(): boolean {
	const { data } = useQuery( mcpConnectionsQuery() );

	return !! data && data.connections.length === 0 && data.other_connections === 0;
}

/** Offers to connect ChatGPT or Claude to WordPress.com, to work on the preview site from there. */
export default function ConnectAiCard( { site }: { site: Site } ) {
	const { recordTracksEvent } = useAnalytics();
	const isSingleColumn = useViewportMatch( 'medium', '<' );
	const agents = getConnectAgents().filter(
		( agent ) => agent.key === 'chatgpt' || agent.key === 'claude'
	);

	return (
		<Card>
			<CardBody>
				<VStack spacing={ 4 }>
					<SectionHeader
						level={ 3 }
						title={ __( 'Work on it with AI' ) }
						description={ __( 'Connect ChatGPT or Claude, then ask it to change your site.' ) }
					/>
					<Grid columns={ isSingleColumn ? 1 : 2 } gap="lg">
						{ agents.map( ( agent ) => (
							<Card key={ agent.key } size="small">
								<CardBody>
									<HStack spacing={ 3 }>
										<AgentLogo agent={ agent } />
										<FlexBlock>
											<VStack spacing={ 0 }>
												<Text weight={ 600 }>{ agent.name }</Text>
												<Text variant="muted" size={ 12 }>
													{ agent.description }
												</Text>
											</VStack>
										</FlexBlock>
										<Button
											__next40pxDefaultSize
											variant="secondary"
											size="compact"
											href={ agent.href }
											target="_blank"
											rel="noopener noreferrer"
											icon={ external }
											iconPosition="right"
											aria-label={ sprintf(
												/* translators: %s: the AI tool's name, ChatGPT or Claude. */
												__( 'Connect %s (opens in a new tab)' ),
												agent.name
											) }
											onClick={ () =>
												recordTracksEvent( 'calypso_dashboard_site_overview_preview_click', {
													site_id: site.ID,
													action: `connect_${ agent.key }`,
												} )
											}
										>
											{ __( 'Connect' ) }
										</Button>
									</HStack>
								</CardBody>
							</Card>
						) ) }
					</Grid>
				</VStack>
			</CardBody>
		</Card>
	);
}
