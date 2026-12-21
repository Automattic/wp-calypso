import { domainQuery, domainForwardingQuery, queryClient } from '@automattic/api-queries';
import { createRoute, createLazyRoute } from '@tanstack/react-router';
import { __ } from '@wordpress/i18n';
import { domainForwardingRoute } from '../route';

export const domainForwardingAddRoute = createRoute( {
	head: () => ( {
		meta: [
			{
				title: __( 'Add forwarding' ),
			},
		],
	} ),
	getParentRoute: () => domainForwardingRoute,
	path: 'add',
	loader: async ( { params: { domainName } } ) => {
		await Promise.all( [
			queryClient.ensureQueryData( domainQuery( domainName ) ),
			queryClient.ensureQueryData( domainForwardingQuery( domainName ) ),
		] );
	},
} ).lazy( () =>
	import( '.' ).then( ( d ) =>
		createLazyRoute( 'domain-forwarding-add' )( {
			component: d.default,
		} )
	)
);
