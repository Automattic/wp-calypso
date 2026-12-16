import { domainGlueRecordsQuery, queryClient } from '@automattic/api-queries';
import { createRoute, createLazyRoute, lazyRouteComponent, Outlet } from '@tanstack/react-router';
import { __ } from '@wordpress/i18n';
import { domainRoute } from '../route';

export const domainGlueRecordsRoute = createRoute( {
	head: () => ( {
		meta: [
			{
				title: __( 'Glue records' ),
			},
		],
	} ),
	getParentRoute: () => domainRoute,
	path: 'glue-records',
	loader: ( { params: { domainName } } ) =>
		queryClient.ensureQueryData( domainGlueRecordsQuery( domainName ) ),
	component: Outlet,
	errorComponent: lazyRouteComponent( () => import( './error' ) ),
} );

export const domainGlueRecordsIndexRoute = createRoute( {
	getParentRoute: () => domainGlueRecordsRoute,
	path: '/',
} ).lazy( () =>
	import( '.' ).then( ( d ) =>
		createLazyRoute( 'domain-glue-records-index' )( {
			component: d.default,
		} )
	)
);
