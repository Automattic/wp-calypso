import { Tooltip } from '@wordpress/components';
import { __ } from '@wordpress/i18n';
import { Badge, Link, Stack } from '@wordpress/ui';
import { useMemo } from 'react';
import { useLocale } from '../../../app/locale';
import RouterLink from '../../../components/router-link';
import { Text } from '../../../components/text';
import TimeSince from '../../../components/time-since';
import { BranchDisplay } from '../components/branch-display';
import {
	DeploymentStatusBadge,
	DeploymentStatusValue,
} from '../components/deployment-status-badge';
import { getDeploymentTimeTooltipText } from '../utils/get-deployment-time-tooltip-text';
import type { DeploymentRunWithDeploymentInfo } from '@automattic/api-core';
import type { Field } from '@wordpress/dataviews';

import './style.scss';

interface FilterOptions {
	siteSlug: string;
	repositoryFilter?: string;
	repositoryOptions: { value: string; label: string }[];
	userNameOptions: { value: string; label: string }[];
}

export function useFields( {
	siteSlug,
	repositoryFilter,
	repositoryOptions = [],
	userNameOptions = [],
}: FilterOptions ): Field< DeploymentRunWithDeploymentInfo >[] {
	const locale = useLocale();
	return useMemo(
		() => [
			{
				id: 'repository',
				label: __( 'Repository' ),
				enableHiding: false,
				enableGlobalSearch: true,
				elements: repositoryOptions,
				filterBy: {
					operators: [ 'isAny' ],
					...( repositoryFilter && { isPrimary: true } ),
				},
				getValue: ( { item } ) => item.repository_name,
				render: ( { item } ) => {
					const [ , repo ] = item.repository_name.split( '/' );

					return (
						<RouterLink
							to={ `/sites/${ siteSlug }/settings/repositories/manage/${ item.code_deployment_id }` }
						>
							{ repo }
						</RouterLink>
					);
				},
			},
			{
				id: 'commit',
				label: __( 'Commits' ),
				enableGlobalSearch: true,
				enableSorting: false,
				getValue: ( { item } ) => {
					return item.metadata?.commit_message || '';
				},
				render: ( { item } ) => {
					if ( ! item.metadata ) {
						return <Text tone="muted">{ __( 'No commit info' ) }</Text>;
					}

					const { commit_message, commit_sha, author } = item.metadata;
					const [ installation, repo ] = item.repository_name.split( '/' );
					const shortSha = commit_sha?.substring( 0, 7 ) || '';

					return (
						<Stack direction="column" gap="xs" className="deployment-fields__commit">
							<Text title={ commit_message } className="deployment-fields__commit-message">
								{ commit_message }
							</Text>
							<Stack
								gap="md"
								align="center"
								justify="flex-start"
								style={ { width: 'max-content' } }
							>
								<Link
									openInNewTab
									href={ `https://github.com/${ installation }/${ repo }/commit/${ commit_sha }` }
								>
									<Text variant="body-sm" render={ <code /> } style={ { color: 'inherit' } }>
										{ shortSha }
									</Text>
								</Link>
								<BranchDisplay branchName={ item.branch_name } />
								<Stack
									align="center"
									justify="flex-start"
									render={ <div style={ { gap: '6px' } } /> }
								>
									<img
										src={ author.avatar_url }
										alt={ author.name }
										width={ 16 }
										height={ 16 }
										style={ { borderRadius: '50%' } }
									/>
									<Text variant="body-sm" className="deployment-fields__author">
										{ author.name }
									</Text>
								</Stack>
								{ item.is_active_deployment && <Badge>{ __( 'Latest Deployment' ) }</Badge> }
							</Stack>
						</Stack>
					);
				},
			},
			{
				id: 'status',
				label: __( 'Status' ),
				getValue: ( { item } ) => {
					return item.status;
				},
				elements: [
					{ value: 'pending', label: __( 'Pending' ) },
					{ value: 'queued', label: __( 'Queued' ) },
					{ value: 'running', label: __( 'Deploying' ) },
					{ value: 'success', label: __( 'Deployed' ) },
					{ value: 'failed', label: __( 'Error' ) },
					{ value: 'warnings', label: __( 'Warnings' ) },
					{ value: 'building', label: __( 'Building' ) },
					{ value: 'dispatched', label: __( 'Dispatched' ) },
					{ value: 'unknown', label: __( 'Unknown' ) },
				],
				filterBy: {
					operators: [ 'is' ],
				},
				render: ( { item } ) => {
					return <DeploymentStatusBadge status={ item.status as DeploymentStatusValue } />;
				},
			},
			{
				id: 'username',
				label: __( 'Username' ),
				enableGlobalSearch: true,
				elements: userNameOptions,
				filterBy: {
					operators: [ 'isAny' ],
				},
				getValue: ( { item } ) => {
					return item.metadata?.author?.name || '';
				},
				render: ( { item } ) => {
					if ( ! item.metadata?.author ) {
						return <Text tone="muted">{ __( 'Unknown' ) }</Text>;
					}
					return <Text>{ item.metadata.author.name }</Text>;
				},
			},
			{
				id: 'created_on',
				label: __( 'Date' ),
				getValue: ( { item } ) => {
					return item.created_on;
				},
				render: ( { item } ) => (
					<div>
						<Tooltip
							text={ getDeploymentTimeTooltipText(
								locale,
								item.completed_on,
								item.created_on,
								item.status
							) }
						>
							<TimeSince timestamp={ item.created_on } hideTitle />
						</Tooltip>
					</div>
				),
			},
			{
				id: 'is_active_deployment',
				type: 'boolean',
				label: __( 'Active deployment' ),
				elements: [
					{ value: true, label: __( 'Active' ) },
					{ value: false, label: __( 'Not active' ) },
				],
				filterBy: {
					operators: [ 'is' ],
				},
				getValue: ( { item } ) => {
					return item.is_active_deployment || false;
				},
				render: ( { item } ) => ( item.is_active_deployment ? __( 'Active' ) : __( 'Not active' ) ),
			},
		],
		[ repositoryOptions, userNameOptions, locale, siteSlug, repositoryFilter ]
	);
}
