import {
	createStagingSite,
	deleteStagingSite,
	fetchStagingSiteOf,
	fetchStagingSiteSyncState,
	pullFromStaging,
	pushToStaging,
	validateStagingSiteQuota,
} from '@automattic/api-core';
import { mutationOptions, queryOptions } from '@tanstack/react-query';
import { queryClient } from './query-client';
import type { StagingSyncOptions } from '@automattic/api-core';

export const hasStagingSiteQuery = ( productionSiteId: number ) =>
	queryOptions( {
		queryKey: [ 'site', productionSiteId, 'has-staging-site' ],
		queryFn: () => fetchStagingSiteOf( productionSiteId ),
		select: ( data ) => data.length > 0,
	} );

export const isCreatingStagingSiteQuery = ( stagingSiteId: number ) =>
	queryOptions( {
		queryKey: [ 'staging-site', stagingSiteId, 'is-creating' ],
		queryFn: () => Promise.resolve( false ),
		staleTime: Infinity,
	} );

export const stagingSiteCreateMutation = ( siteId: number ) =>
	mutationOptions( {
		meta: { statId: 'staging-site-create' },
		mutationFn: () => createStagingSite( siteId ),
		onMutate: () => {
			queryClient.setQueryData( isCreatingStagingSiteQuery( siteId ).queryKey, true );
		},
	} );

export const isDeletingStagingSiteQuery = ( stagingSiteId: number ) =>
	queryOptions( {
		queryKey: [ 'staging-site', stagingSiteId, 'is-deleting' ],
		queryFn: () => Promise.resolve( false ),
		staleTime: Infinity,
	} );

export const stagingSiteDeleteMutation = ( stagingSiteId: number, productionSiteId: number ) =>
	mutationOptions( {
		meta: { statId: 'staging-site-delete' },
		mutationFn: () => deleteStagingSite( stagingSiteId, productionSiteId ),
		onSuccess: () => {
			queryClient.setQueryData( isDeletingStagingSiteQuery( stagingSiteId ).queryKey, true );
		},
	} );

export const stagingSiteSyncStateQuery = ( siteId: number ) =>
	queryOptions( {
		queryKey: [ 'site', siteId, 'staging-site-sync-state' ],
		queryFn: () => fetchStagingSiteSyncState( siteId ),
	} );

export const hasValidQuotaQuery = ( siteId: number ) =>
	queryOptions( {
		queryKey: [ 'site', siteId, 'has-valid-quota' ],
		queryFn: () => validateStagingSiteQuota( siteId ),
		staleTime: 10 * 1000,
	} );

export const PUSH_TO_STAGING = 'push-to-staging-site-mutation-key';
export const PULL_FROM_STAGING = 'pull-from-staging-site-mutation-key';

export const pushToStagingMutation = ( productionSiteId: number, stagingSiteId: number ) =>
	mutationOptions( {
		meta: { statId: 'staging-site-push' },
		mutationKey: [ PUSH_TO_STAGING, stagingSiteId ],
		mutationFn: ( options: StagingSyncOptions ) =>
			pushToStaging( productionSiteId, stagingSiteId, options ),
		onSuccess: () => {
			queryClient.invalidateQueries( {
				queryKey: stagingSiteSyncStateQuery( productionSiteId ).queryKey,
			} );
		},
	} );

export const pullFromStagingMutation = ( productionSiteId: number, stagingSiteId: number ) =>
	mutationOptions( {
		meta: { statId: 'staging-site-pull' },
		mutationKey: [ PULL_FROM_STAGING, stagingSiteId ],
		mutationFn: ( options: StagingSyncOptions ) =>
			pullFromStaging( productionSiteId, stagingSiteId, options ),
		onSuccess: () => {
			queryClient.invalidateQueries( {
				queryKey: stagingSiteSyncStateQuery( productionSiteId ).queryKey,
			} );
		},
	} );
