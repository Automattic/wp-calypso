import { domainDiagnosticsQuery, queryClient } from '@automattic/api-queries';
import { createRoute, createLazyRoute } from '@tanstack/react-router';
import { __ } from '@wordpress/i18n';
import { domainRoute } from '../route';

export const domainDiagnosticsRoute = createRoute( {
	head: () => ( {
		meta: [
			{
				title: __( 'Diagnostics' ),
			},
		],
	} ),
	getParentRoute: () => domainRoute,
	path: 'diagnostics',
	loader: ( { params: { domainName } } ) => {
		return queryClient.ensureQueryData( domainDiagnosticsQuery( domainName ) );
	},
} ).lazy( () =>
	import( '.' ).then( ( d ) =>
		createLazyRoute( 'domain-diagnostics' )( {
			component: d.default,
		} )
	)
);
