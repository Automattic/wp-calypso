import { domainDnsQuery, queryClient } from '@automattic/api-queries';
import { createRoute, createLazyRoute } from '@tanstack/react-router';
import { __ } from '@wordpress/i18n';
import { domainRoute } from '../route';

// Domain DNS routes
export const domainDnsRoute = createRoute( {
	head: () => ( {
		meta: [
			{
				title: __( 'DNS records' ),
			},
		],
	} ),
	getParentRoute: () => domainRoute,
	path: 'dns',
	loader: ( { params: { domainName } } ) =>
		queryClient.ensureQueryData( domainDnsQuery( domainName ) ),
} );

export const domainDnsIndexRoute = createRoute( {
	getParentRoute: () => domainDnsRoute,
	path: '/',
} ).lazy( () =>
	import( '.' ).then( ( d ) =>
		createLazyRoute( 'domain-dns-index' )( {
			component: d.default,
		} )
	)
);
