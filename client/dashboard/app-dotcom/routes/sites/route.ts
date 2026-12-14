import {
	hasDeletedSitesQuery,
	isAutomatticianQuery,
	rawUserPreferencesQuery,
	queryClient,
} from '@automattic/api-queries';
import { createRoute } from '@tanstack/react-router';
import { __ } from '@wordpress/i18n';
import { AUTH_QUERY_KEY } from '../../../app/auth';
import { rootRoute } from '../../../app/router/root';
import { validateDataViewsSearch } from '../../../utils/dataviews-search';
import { userHasNoLiveSites } from '../../../utils/user';
import type { SitesSearch } from '.';
import type { User } from '@automattic/api-core';

export const sitesRoute = createRoute( {
	head: () => ( {
		meta: [
			{
				title: __( 'Sites' ),
			},
		],
	} ),
	getParentRoute: () => rootRoute,
	path: 'sites',
	validateSearch: ( search ): SitesSearch => ( {
		...validateDataViewsSearch( search ),
		restored: search.restored ? true : undefined,
		is_deleted: typeof search.is_deleted === 'boolean' ? search.is_deleted : undefined,
	} ),
	loader: async () => {
		const user = queryClient.getQueryData< User >( AUTH_QUERY_KEY );
		await Promise.all( [
			queryClient.ensureQueryData( isAutomatticianQuery() ),
			queryClient.ensureQueryData( rawUserPreferencesQuery() ),
			// Settle the deleted-sites check before first paint.
			userHasNoLiveSites( user ) && queryClient.ensureQueryData( hasDeletedSitesQuery() ),
		] );
	},
} );
