import {
	wordpressAgentSlackConnectionsQuery,
	wordpressAgentSlackDisconnectMutation,
	wordpressAgentSlackOauthMutation,
	wordpressAgentSlackPairMutation,
} from '@automattic/api-queries';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Button, Notice, Spinner } from '@wordpress/components';
import { __, sprintf } from '@wordpress/i18n';
import { plus } from '@wordpress/icons';
import { Badge, Stack } from '@wordpress/ui';
import { useId, useState } from 'react';
import SlackMark from 'calypso/assets/images/logos/slack-mark.svg';
import { useAnalytics } from '../../../../app/analytics';
import { useAuth } from '../../../../app/auth';
import { Card, CardBody, CardDivider } from '../../../../components/card';
import { SectionHeader } from '../../../../components/section-header';
import { Text } from '../../../../components/text';
import ChannelTitle from '../channel-title';
import type { ReactNode } from 'react';

interface WordPressAgentSlackProps {
	pairToken?: string;
	slackStatus?: string;
}

function getErrorMessage( error: unknown, fallback: string ): string {
	return error instanceof Error && error.message ? error.message : fallback;
}

export default function WordPressAgentSlack( {
	pairToken,
	slackStatus,
}: WordPressAgentSlackProps ) {
	const { recordTracksEvent } = useAnalytics();
	const { user } = useAuth();
	const queryClient = useQueryClient();
	const [ paired, setPaired ] = useState( false );
	const connectionsLabelId = useId();
	const connectionsQuery = useQuery( wordpressAgentSlackConnectionsQuery() );
	const oauthMutation = useMutation( wordpressAgentSlackOauthMutation() );
	const pairMutation = useMutation( wordpressAgentSlackPairMutation( queryClient ) );
	const disconnectMutation = useMutation( wordpressAgentSlackDisconnectMutation( queryClient ) );

	const displayName = user.display_name;
	const username =
		displayName && user.username && displayName !== user.username
			? `${ displayName } (@${ user.username })`
			: displayName || user.username;
	const pairingTitle = username
		? sprintf(
				/* translators: %s is the WordPress.com user's display name and/or username. */
				__( 'Connect your WordPress.com account %s to this Slack workspace?' ),
				username
			)
		: __( 'Connect your WordPress.com account to this Slack workspace?' );
	const installTitle = __( 'Chat in Slack' );
	const installDescription = pairToken
		? __( 'This is a separate step for adding WordPress Agent to a different Slack workspace.' )
		: __( 'Manage your sites and message your agent from Slack.' );
	const isActionPending =
		oauthMutation.isPending || pairMutation.isPending || disconnectMutation.isPending;
	const error =
		connectionsQuery.error || oauthMutation.error || pairMutation.error || disconnectMutation.error;
	let errorFallback: string = __( 'Could not load your Slack connections.' );
	if ( oauthMutation.error ) {
		errorFallback = __( 'Could not start Slack installation.' );
	} else if ( pairMutation.error ) {
		errorFallback = __( 'Could not connect your Slack account.' );
	} else if ( disconnectMutation.error ) {
		errorFallback = __( 'Could not disconnect this workspace.' );
	}

	const install = () => {
		oauthMutation.mutate( undefined, {
			onSuccess: ( response ) => {
				recordTracksEvent( 'calypso_wordpress_agent_slack_install_started' );
				window.location.assign( response.authorize_url );
			},
		} );
	};

	const pair = () => {
		if ( ! pairToken ) {
			return;
		}

		pairMutation.mutate( pairToken, {
			onSuccess: () => {
				recordTracksEvent( 'calypso_wordpress_agent_slack_pair_success' );
				setPaired( true );
			},
			onError: () => {
				recordTracksEvent( 'calypso_wordpress_agent_slack_pair_error' );
			},
		} );
	};

	const disconnect = ( teamId: string ) => {
		disconnectMutation.mutate( teamId, {
			onSuccess: () => {
				recordTracksEvent( 'calypso_wordpress_agent_slack_disconnect' );
			},
		} );
	};
	let connectionsContent: ReactNode;
	if ( connectionsQuery.isLoading ) {
		connectionsContent = (
			<div className="wordpress-agent-slack__loading">
				<Spinner />
			</div>
		);
	} else if ( connectionsQuery.data?.length ) {
		connectionsContent = connectionsQuery.data.map( ( connection ) => (
			<div key={ connection.team_id } className="wordpress-agent-slack__workspace">
				<span className="wordpress-agent-slack__workspace-avatar" aria-hidden="true">
					{ connection.team_name.charAt( 0 ).toUpperCase() }
				</span>
				<div className="wordpress-agent-slack__workspace-details">
					<Stack direction="row" align="center" gap="sm">
						<h4 className="wordpress-agent-slack__workspace-name">{ connection.team_name }</h4>
						{ connection.installed && <Badge intent="stable">{ __( 'Connected' ) }</Badge> }
					</Stack>
					{ ! connection.installed && (
						<Text variant="muted">
							{ __( 'The app is no longer installed in this workspace.' ) }
						</Text>
					) }
					{ connection.installed && connection.is_owner && (
						<Text variant="muted">{ __( 'Integration owner' ) }</Text>
					) }
				</div>
				<Button
					__next40pxDefaultSize
					variant="secondary"
					isDestructive
					onClick={ () => disconnect( connection.team_id ) }
					isBusy={
						disconnectMutation.isPending && disconnectMutation.variables === connection.team_id
					}
					disabled={ isActionPending }
				>
					{ __( 'Disconnect' ) }
				</Button>
			</div>
		) );
	} else {
		connectionsContent = null;
	}

	const hasConnections = Boolean( connectionsQuery.data?.length );
	const installLabel =
		pairToken || hasConnections ? __( 'Add to another workspace' ) : __( 'Add to Slack' );
	const installButton = hasConnections ? (
		<Button
			__next40pxDefaultSize
			variant="secondary"
			icon={ plus }
			onClick={ install }
			isBusy={ oauthMutation.isPending }
			disabled={ isActionPending }
		>
			{ installLabel }
		</Button>
	) : (
		<Button
			__next40pxDefaultSize
			variant="primary"
			className="wordpress-agent-slack__install-button"
			onClick={ install }
			isBusy={ oauthMutation.isPending }
			disabled={ isActionPending }
		>
			<img src={ SlackMark } alt="" width={ 20 } height={ 20 } />
			{ /* Wrap in span; avoids a Google Translate DOM crash (react/react#11538) */ }
			<span>{ installLabel }</span>
		</Button>
	);

	return (
		<Stack direction="column" gap="lg">
			{ slackStatus === 'connected' && (
				<Notice status="success" isDismissible={ false }>
					{ __( 'WordPress Agent was installed successfully.' ) }
				</Notice>
			) }
			{ slackStatus && slackStatus !== 'connected' && (
				<Notice status="error" isDismissible={ false }>
					{ __( 'Slack installation could not be completed. Please try again.' ) }
				</Notice>
			) }
			{ paired && (
				<Notice status="success" isDismissible={ false }>
					{ __( 'Your Slack account is connected.' ) }
				</Notice>
			) }
			{ error && (
				<Notice status="error" isDismissible={ false }>
					{ getErrorMessage( error, errorFallback ) }
				</Notice>
			) }

			{ pairToken && ! paired && (
				<Card>
					<CardBody className="wordpress-agent-connection__row">
						<SectionHeader
							level={ 3 }
							title={ pairingTitle }
							description={ __(
								'WordPress Agent is already installed in this workspace. Connect your account to use your WordPress.com sites when you message it here.'
							) }
						/>
						<Button
							__next40pxDefaultSize
							variant="primary"
							onClick={ pair }
							isBusy={ pairMutation.isPending }
							disabled={ isActionPending }
						>
							{ __( 'Connect account' ) }
						</Button>
					</CardBody>
				</Card>
			) }

			<Card>
				<CardBody className="wordpress-agent-connection__row">
					<SectionHeader
						level={ 3 }
						title={
							<ChannelTitle icon={ <img src={ SlackMark } alt="" width={ 24 } height={ 24 } /> }>
								{ installTitle }
							</ChannelTitle>
						}
						description={ installDescription }
					/>
					{ ! hasConnections && installButton }
				</CardBody>

				{ hasConnections && (
					<>
						<CardDivider />
						<CardBody>
							<Stack direction="column" gap="md">
								<div role="group" aria-labelledby={ connectionsLabelId }>
									<Stack direction="column" gap="md">
										<Text
											as="p"
											className="wordpress-agent-slack__connections-label"
											id={ connectionsLabelId }
										>
											{ __( 'Connected workspaces' ) }
										</Text>
										{ connectionsContent }
									</Stack>
								</div>
								<div>{ installButton }</div>
							</Stack>
						</CardBody>
					</>
				) }
			</Card>
		</Stack>
	);
}
