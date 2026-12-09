import {
	siteBySlugQuery,
	codeDeploymentsQuery,
	codeDeploymentRunsQuery,
} from '@automattic/api-queries';
import {
	useSuspenseQuery,
	useQuery,
	useQueries,
	useQueryClient,
	type UseQueryResult,
} from '@tanstack/react-query';
import { Button, Modal } from '@wordpress/components';
import { filterSortAndPaginate } from '@wordpress/dataviews';
import { createInterpolateElement } from '@wordpress/element';
import { __, sprintf } from '@wordpress/i18n';
import { Icon, seen } from '@wordpress/icons';
import { useState, useMemo, useCallback, type ReactNode } from 'react';
import { usePersistentView } from '../../../../../app/hooks/use-persistent-view';
import { PerformanceTrackerStop } from '../../../../../app/performance-tracking';
import { DataViews } from '../../../../../components/dataviews';
import { DataViewsCard } from '../../../../../components/dataviews-card';
import { DataViewsEmptyStateLayout } from '../../../../../components/dataviews-empty-state-layout';
import InlineSupportLink from '../../../../../components/inline-support-link';
import { PageHeader } from '../../../../../components/page-header';
import PageLayout from '../../../../../components/page-layout';
import RouterLink from '../../../../../components/router-link';
import RouterLinkButton from '../../../../../components/router-link-button';
import { SitesNoticeArbiter } from '../../../../../sites/components/notice-arbiter';
import { DeploymentLogsModalContent } from '../../../../../sites/deployments/components/deployment-logs-modal-content';
import { TriggerDeploymentModalForm } from '../../../../../sites/deployments/components/trigger-deployment-modal-form';
import { useFields } from '../../../../../sites/deployments/dataviews/deployment-fields';
import {
	DEFAULT_VIEW,
	DEFAULT_LAYOUTS,
} from '../../../../../sites/deployments/dataviews/deployment-views';
import type { DeploymentsSearch } from '../../../../../sites/deployments/utils/deployments-search';
import type {
	DeploymentRun,
	DeploymentRunWithDeploymentInfo,
	CodeDeploymentData,
} from '@automattic/api-core';
import type { View } from '@wordpress/dataviews';

function DeploymentsEmptyState( { view, siteSlug }: { view: View; siteSlug: string } ) {
	let title: string = __( 'No deployments yet' );
	let description: ReactNode = createInterpolateElement(
		__(
			'Deployments from your <repositoriesLink>connected repositories</repositoriesLink> will appear here.'
		),
		{
			repositoriesLink: <RouterLink to={ `/sites/${ siteSlug }/settings/repositories` } />,
		}
	);

	if ( ( view.filters && view.filters.length > 0 ) || view.search ) {
		title = __( 'No deployments found' );

		if ( view.search ) {
			description = sprintf(
				/** translators: %s: search query string */
				__( 'Your search for “%s” did not return any results.' ),
				view.search
			);
		}

		if ( view.filters && view.filters.length > 0 ) {
			description = __( 'No deployments found for the selected filters.' );
		}
	}

	return <DataViewsEmptyStateLayout isBorderless title={ title } description={ description } />;
}

function DeploymentsList( {
	siteSlug,
	search = {},
}: {
	siteSlug: string;
	search?: DeploymentsSearch;
} ) {
	const { data: site } = useSuspenseQuery( siteBySlugQuery( siteSlug ) );
	const queryClient = useQueryClient();
	const [ isModalTriggerDeploymentOpen, setIsModalTriggerDeploymentOpen ] = useState( false );
	const closeModalTriggerDeployment = () => setIsModalTriggerDeploymentOpen( false );
	const { view, updateView, resetView } = usePersistentView( {
		slug: 'site-deployments',
		defaultView: DEFAULT_VIEW,
		queryParams: search,
		queryParamFilterFields: [ 'repository' ],
	} );
	const { data: deployments = [], isLoading: isLoadingDeployments } = useQuery(
		codeDeploymentsQuery( site.ID )
	);

	const combineDeploymentRuns = useCallback(
		( results: UseQueryResult< DeploymentRun[] >[] ) => {
			const allRuns: DeploymentRunWithDeploymentInfo[] = [];

			results.forEach( ( query, index ) => {
				const deployment = deployments[ index ];
				if ( query.data && deployment ) {
					const runsWithInfo = query.data.map( ( run: DeploymentRun ) => {
						const isActiveDeployment =
							deployment.current_deployment_run?.id === run.id ||
							( ! deployment.current_deployment_run &&
								deployment.current_deployed_run?.id === run.id );

						return {
							...run,
							repository_name: deployment.repository_name,
							branch_name: deployment.branch_name,
							is_automated: deployment.is_automated,
							is_active_deployment: isActiveDeployment,
						};
					} );
					allRuns.push( ...runsWithInfo );
				}
			} );

			return {
				deploymentRuns: allRuns,
				isLoadingRuns: results.some( ( query ) => query.isLoading ),
			};
		},
		[ deployments ]
	);

	// Fetch all deployment runs in parallel and transform via the memoized combiner.
	const { deploymentRuns, isLoadingRuns } = useQueries( {
		queries: deployments.map( ( deployment: CodeDeploymentData ) => ( {
			...codeDeploymentRunsQuery( site.ID, deployment.id ),
			refetchInterval: 5000,
			meta: {
				persist: false,
			},
		} ) ),
		combine: combineDeploymentRuns,
	} );

	const isLoading = isLoadingDeployments || isLoadingRuns;

	const repositoryOptions = useMemo( () => {
		return Array.from( new Set( deploymentRuns.map( ( item ) => item.repository_name ) ) )
			.sort()
			.map( ( repo ) => ( {
				value: repo,
				label: repo.split( '/' )[ 1 ] || repo,
			} ) );
	}, [ deploymentRuns ] );

	const userNameOptions = useMemo( () => {
		return Array.from(
			new Set(
				deploymentRuns.map( ( item ) => item.metadata?.author?.name ).filter( Boolean ) as string[]
			)
		)
			.sort()
			.map( ( name ) => ( {
				value: name,
				label: name,
			} ) );
	}, [ deploymentRuns ] );

	const fields = useFields( {
		siteSlug,
		repositoryFilter: search.repository,
		repositoryOptions,
		userNameOptions,
	} );

	const { data: filteredData, paginationInfo } = filterSortAndPaginate(
		deploymentRuns,
		view,
		fields
	);

	const handleDeploymentTriggered = () => {
		queryClient.invalidateQueries( {
			queryKey: codeDeploymentsQuery( site.ID ).queryKey,
		} );
	};

	const getTriggerDeploymentTitle = () => {
		if ( isLoadingDeployments ) {
			return __( 'Loading repositories…' );
		} else if ( ! deployments.length ) {
			return __( 'No connected repositories' );
		}
	};

	return (
		<PageLayout
			header={
				<PageHeader
					title={ __( 'Deployments' ) }
					description={ createInterpolateElement(
						__( 'Automate updates from GitHub to streamline workflows. <learnMoreLink />' ),
						{
							learnMoreLink: <InlineSupportLink supportContext="github-deployments" />,
						}
					) }
					actions={
						<>
							<RouterLinkButton
								to={ `/sites/${ siteSlug }/settings/repositories` }
								variant="secondary"
								__next40pxDefaultSize
							>
								{ __( 'Go to repositories' ) }
							</RouterLinkButton>
							<Button
								variant="primary"
								__next40pxDefaultSize
								onClick={ () => {
									setIsModalTriggerDeploymentOpen( true );
								} }
								disabled={ isLoadingDeployments || ! deployments.length }
								title={ getTriggerDeploymentTitle() }
							>
								{ __( 'Trigger deployment' ) }
							</Button>
						</>
					}
				/>
			}
			notices={ <SitesNoticeArbiter /> }
		>
			<DataViewsCard>
				<DataViews
					actions={ [
						{
							id: 'view-logs',
							label: __( 'View logs' ),
							isPrimary: true,
							icon: <Icon icon={ seen } />,
							RenderModal: ( { items, closeModal } ) => (
								<DeploymentLogsModalContent
									onRequestClose={ () => {
										closeModal?.();
									} }
									deployment={ items[ 0 ] }
									siteId={ site.ID }
								/>
							),
							hideModalHeader: true,
							modalSize: 'large',
						},
					] }
					data={ filteredData }
					fields={ fields }
					view={ view }
					onChangeView={ updateView }
					onReset={ resetView }
					isLoading={ isLoading }
					defaultLayouts={ DEFAULT_LAYOUTS }
					paginationInfo={ paginationInfo }
					getItemId={ ( item ) => item.id.toString() }
					empty={ <DeploymentsEmptyState view={ view } siteSlug={ siteSlug } /> }
				/>
			</DataViewsCard>

			{ isModalTriggerDeploymentOpen && (
				<Modal
					title={ __( 'Trigger manual deploy' ) }
					onRequestClose={ closeModalTriggerDeployment }
					size="medium"
				>
					<TriggerDeploymentModalForm
						deployments={ deployments }
						isStagingSite={ site.is_wpcom_staging_site }
						onClose={ closeModalTriggerDeployment }
						onSuccess={ handleDeploymentTriggered }
					/>
				</Modal>
			) }
			{ ! isLoading && <PerformanceTrackerStop /> }
		</PageLayout>
	);
}

export default DeploymentsList;
