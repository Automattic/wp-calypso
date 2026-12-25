import {
	createSiteUpdateSchedule,
	deleteSiteUpdateSchedule,
	editSiteUpdateSchedule,
	fetchHostingUpdateSchedules,
	fetchSiteUpdateSchedules,
	setSiteUpdateScheduleActive,
} from '@automattic/api-core';
import { mutationOptions, queryOptions } from '@tanstack/react-query';
import { queryClient } from './query-client';
import type {
	CreateSiteUpdateScheduleBody,
	EditSiteUpdateScheduleBody,
	UpdateSchedule,
} from '@automattic/api-core';

// Query: hosting (multi-site) schedules
export const hostingUpdateSchedulesQuery = () =>
	queryOptions( {
		queryKey: [ 'hosting', 'update-schedules' ],
		queryFn: () => fetchHostingUpdateSchedules(),
	} );

// Query: single-site schedules
export const siteUpdateSchedulesQuery = ( siteId: number ) =>
	queryOptions( {
		queryKey: [ 'site', siteId, 'update-schedules' ],
		queryFn: async () => {
			const response = await fetchSiteUpdateSchedules( siteId );

			return (
				Object.entries( response )
					// Convert map to array and attach id
					.map( ( [ id, update ] ) => ( { ...update, id } ) as UpdateSchedule )
					// Sort by timestamp ascending
					.sort( ( a, b ) => ( a.timestamp ?? 0 ) - ( b.timestamp ?? 0 ) )
			);
		},
	} );

const invalidateSiteUpdateSchedules = ( siteId: number ) => {
	queryClient.invalidateQueries( siteUpdateSchedulesQuery( siteId ) );
};

// Mutation: create single-site schedule
export const siteUpdateScheduleCreateMutation = ( siteId: number ) =>
	mutationOptions( {
		meta: { statId: 'site-upd-sched-create' },
		mutationFn: ( body: CreateSiteUpdateScheduleBody ) => createSiteUpdateSchedule( siteId, body ),
		onSuccess: () => {
			invalidateSiteUpdateSchedules( siteId );
		},
	} );

// Mutation: edit single-site schedule
export const siteUpdateScheduleEditMutation = ( siteId: number ) =>
	mutationOptions( {
		meta: { statId: 'site-upd-sched-edit' },
		mutationFn: ( variables: { scheduleId: string; body: EditSiteUpdateScheduleBody } ) =>
			editSiteUpdateSchedule( siteId, variables.scheduleId, variables.body ),
		onSuccess: () => {
			invalidateSiteUpdateSchedules( siteId );
		},
	} );

// Mutation: delete single-site schedule
export const siteUpdateScheduleDeleteMutation = ( siteId: number ) =>
	mutationOptions( {
		meta: { statId: 'site-upd-sched-delete' },
		mutationFn: ( scheduleId: string ) => deleteSiteUpdateSchedule( siteId, scheduleId ),
		onSuccess: () => {
			invalidateSiteUpdateSchedules( siteId );
		},
	} );

// Mutation: toggle active for any site (siteId provided in variables)
export const siteUpdateScheduleSetActiveMutation = () =>
	mutationOptions( {
		meta: { statId: 'site-upd-sched-activate' },
		mutationFn: ( variables: { siteId: number; scheduleId: string; active: boolean } ) =>
			setSiteUpdateScheduleActive( variables.siteId, variables.scheduleId, variables.active ),
		onSuccess: ( _data, variables ) => {
			invalidateSiteUpdateSchedules( variables.siteId );
			queryClient.invalidateQueries( hostingUpdateSchedulesQuery() );
		},
	} );

// Batch create across multiple sites
export const updateSchedulesBatchCreateMutation = ( siteIds: number[] ) =>
	mutationOptions( {
		meta: { statId: 'site-upd-sched-batch-create' },
		mutationFn: async ( body: CreateSiteUpdateScheduleBody ) => {
			const results = await Promise.all(
				siteIds.map( async ( siteId ) => {
					try {
						const response = await createSiteUpdateSchedule( siteId, body );
						return { siteId, response } as const;
					} catch ( error ) {
						return { siteId, error } as const;
					}
				} )
			);
			return results;
		},
		onSuccess: () => {
			siteIds.forEach( ( siteId ) => invalidateSiteUpdateSchedules( siteId ) );
		},
	} );
