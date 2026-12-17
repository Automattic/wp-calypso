import {
	domainsQuery,
	sitesQuery,
	queryClient,
	rawUserPreferencesQuery,
} from '@automattic/api-queries';
import { createRoute, createLazyRoute } from '@tanstack/react-router';
import { __ } from '@wordpress/i18n';
import { rootRoute } from '../../../app/router/root';

export const domainsRoute = createRoute( {
	head: () => ( {
		meta: [
			{
				title: __( 'Domains' ),
			},
		],
	} ),
	getParentRoute: () => rootRoute,
	path: 'domains',
} );

// Standalone domains route - requires rootRoute
export const domainsIndexRoute = createRoute( {
	getParentRoute: () => domainsRoute,
	path: '/',
	loader: async () => {
		await Promise.all( [
			queryClient.ensureQueryData( domainsQuery() ),
			queryClient.ensureQueryData( sitesQuery() ),
			queryClient.ensureQueryData( rawUserPreferencesQuery() ),
		] );
	},
} ).lazy( () =>
	import( '.' ).then( ( d ) =>
		createLazyRoute( 'domains-index' )( {
			component: d.default,
		} )
	)
);
