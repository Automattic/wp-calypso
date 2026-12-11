import { createRoute, createLazyRoute } from '@tanstack/react-router';
import { __ } from '@wordpress/i18n';
import { domainDnsRoute } from '../route';

export const domainDnsAddRoute = createRoute( {
	head: () => ( {
		meta: [
			{
				title: __( 'Add a new DNS record' ),
			},
		],
	} ),
	getParentRoute: () => domainDnsRoute,
	path: 'add',
} ).lazy( () =>
	import( '.' ).then( ( d ) =>
		createLazyRoute( 'domain-dns-add' )( {
			component: d.default,
		} )
	)
);
