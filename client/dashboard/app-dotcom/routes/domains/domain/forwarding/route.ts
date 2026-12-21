import { domainQuery, domainForwardingQuery, queryClient } from '@automattic/api-queries';
import { createRoute, createLazyRoute } from '@tanstack/react-router';
import { __ } from '@wordpress/i18n';
import { domainRoute } from '../route';

// Domain forwarding routes
export const domainForwardingRoute = createRoute( {
	head: () => ( {
		meta: [
			{
				title: __( 'Domain forwarding' ),
			},
		],
	} ),
	getParentRoute: () => domainRoute,
	path: 'forwarding',
	loader: async ( { params: { domainName } } ) => {
		await Promise.all( [
			queryClient.ensureQueryData( domainQuery( domainName ) ),
			queryClient.ensureQueryData( domainForwardingQuery( domainName ) ),
		] );
	},
} );

export const domainForwardingIndexRoute = createRoute( {
	getParentRoute: () => domainForwardingRoute,
	path: '/',
} ).lazy( () =>
	import( '.' ).then( ( d ) =>
		createLazyRoute( 'domain-forwarding-index' )( {
			component: d.default,
		} )
	)
);
