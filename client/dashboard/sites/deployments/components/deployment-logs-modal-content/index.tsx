import { deploymentRunLogsQuery } from '@automattic/api-queries';
import { useQuery } from '@tanstack/react-query';
import { Button, __experimentalHeading as Heading, Spinner } from '@wordpress/components';
import { __ } from '@wordpress/i18n';
import { Badge, Link, Stack } from '@wordpress/ui';
import { useLocale } from '../../../../app/locale';
import { Text } from '../../../../components/text';
import { formatDate } from '../../../../utils/datetime';
import { BranchDisplay } from '../branch-display';
import { DeploymentLogsEntry } from './deployment-logs-entry';
import { DeploymentLogsStatus } from './deployment-logs-status';
import './style.scss';
import type { DeploymentRunWithDeploymentInfo } from '@automattic/api-core';

interface DeploymentLogsModalContentProps {
	onRequestClose: () => void;
	deployment: DeploymentRunWithDeploymentInfo;
	siteId: number;
}

export function DeploymentLogsModalContent( {
	onRequestClose,
	deployment,
	siteId,
}: DeploymentLogsModalContentProps ) {
	const locale = useLocale();

	const isDeploymentInFinalState = ( status: string ) => {
		return [ 'success', 'failed', 'warnings' ].includes( status );
	};

	const isFinalState = isDeploymentInFinalState( deployment.status );
	const {
		data: logEntries = [],
		isLoading,
		isError,
	} = useQuery( {
		...deploymentRunLogsQuery( siteId, deployment.code_deployment_id, deployment.id ),
		refetchInterval: ! isFinalState ? 1000 : undefined,
	} );

	const { commit_message, commit_sha, author } = deployment.metadata;
	const shortSha = commit_sha?.substring( 0, 7 ) || '';
	const [ , repositoryName ] = deployment.repository_name.split( '/' );
	return (
		<Stack direction="column" gap="lg">
			<Stack direction="column" gap="xs">
				<Heading
					upperCase
					size={ 11 }
					weight={ 500 }
					style={ { color: 'var(--dashboard__text-muted-color)' } }
				>
					{ repositoryName }
				</Heading>

				<Text variant="heading-lg" truncate>
					{ commit_message }
				</Text>

				<Stack gap="md" align="center" justify="flex-start">
					{ deployment.is_active_deployment && (
						<Badge intent="draft" style={ { flexShrink: 0 } }>
							{ __( 'Active deployment' ) }
						</Badge>
					) }

					<Link
						openInNewTab
						style={ { flexShrink: 0 } }
						href={ `https://github.com/${ deployment.repository_name }/commit/${ commit_sha }` }
					>
						<Text variant="body-sm" render={ <code /> } style={ { color: 'inherit' } }>
							{ shortSha }
						</Text>
					</Link>

					<div style={ { width: 'auto', flexShrink: 0, maxWidth: '50%' } }>
						<BranchDisplay branchName={ deployment.branch_name } />
					</div>

					<Stack
						align="center"
						justify="flex-start"
						render={ <div style={ { gap: '6px', flexShrink: 0 } } /> }
					>
						<img
							src={ author.avatar_url }
							alt={ author.name }
							width={ 16 }
							height={ 16 }
							style={ { borderRadius: '50%' } }
						/>
						<Text variant="body-sm" style={ { color: 'var(--dashboard__text-muted-color)' } }>
							{ author.name }
						</Text>
					</Stack>

					<DeploymentLogsStatus
						status={ deployment.status }
						startedOn={ deployment.started_on }
						completedOn={ deployment.completed_on }
					/>
				</Stack>
			</Stack>

			{ isError && <Text>{ __( 'Failed to load deployment logs. Please try again.' ) }</Text> }
			{ ! isLoading && isDeploymentInFinalState( deployment.status ) && logEntries.length === 0 && (
				<Text>{ __( 'No logs available for this deployment.' ) }</Text>
			) }

			{ isLoading && (
				<Stack gap="sm" align="center" justify="center">
					<Spinner />
				</Stack>
			) }

			<Stack direction="column" gap="xl">
				{ ! isLoading &&
					( logEntries.length > 0 || ! isDeploymentInFinalState( deployment.status ) ) && (
						<Stack direction="column" gap="sm">
							<div
								className="deployment-logs-modal__log-output"
								style={ {
									maxHeight: '15lh',
									overflowY: 'scroll',
									borderRadius: '4px',
								} }
							>
								<Stack
									direction="column"
									gap="sm"
									style={ {
										width: '100%',
										padding: '16px',
									} }
								>
									{ logEntries.map( ( entry, index ) => (
										<DeploymentLogsEntry
											key={ `${ entry.message }-${ index }` }
											entry={ entry }
											deployment={ deployment }
											siteId={ siteId }
										/>
									) ) }
								</Stack>
							</div>
							<Text className="deployment-logs-modal__created-on">
								{ formatDate( new Date( deployment.created_on ), locale, {
									dateStyle: 'medium',
									timeStyle: 'long',
								} ) }
							</Text>
						</Stack>
					) }

				<Stack align="center" justify="flex-end" render={ <div style={ { gap: '20px' } } /> }>
					{ deployment.metadata.workflow_run_id && (
						<Link
							openInNewTab
							href={ `https://github.com/${ deployment.repository_name }/actions/runs/${ deployment.metadata.workflow_run_id }` }
						>
							{ __( 'View workflow run in GitHub' ) }
						</Link>
					) }
					<Button variant="primary" onClick={ onRequestClose }>
						{ __( 'Close' ) }
					</Button>
				</Stack>
			</Stack>
		</Stack>
	);
}
